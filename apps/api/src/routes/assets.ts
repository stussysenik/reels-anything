import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  ASSET_KINDS,
  asAssetId,
  newAssetId,
  parseSource,
  type AssetKind,
} from "@reels/core";
import { assetTexts, assets, db } from "@reels/db";
import { ApiError } from "../errors";
import { readJson } from "../http";
import { kickNormalize } from "../jobs";
import { mimeMatches, sniffMime } from "../media-types";
import { assetDetailJson, assetJson } from "../serialize";
import { assertSafeUrl } from "../ssrf";
import { storage } from "../storage";

const UPLOAD_LIMIT = 25 * 1024 * 1024;

const createSchema = z.object({
  uri: z.string().trim().min(1),
  kind: z.enum(ASSET_KINDS).optional(),
});

const kindForSource = (sourceKind: "youtube_video" | "youtube_playlist" | "image" | "web_page"): AssetKind => {
  switch (sourceKind) {
    case "youtube_video":
      return "video";
    case "image":
      return "image";
    case "web_page":
      return "web";
    case "youtube_playlist":
      throw new ApiError("source_unparseable", "Playlists are not supported in v0");
  }
};

const kindForMime = (mime: string): AssetKind => {
  const family = mime.split("/")[0];
  if (family === "audio") return "audio";
  if (family === "video") return "video";
  if (family === "image") return "image";
  if (mime === "application/pdf") return "document";
  throw new ApiError("bad_request", `Unsupported upload type ${mime}`);
};

export const assetRoutes = new Hono();

assetRoutes.post("/", async (c) => {
  const input = await readJson(c, createSchema);
  const id = newAssetId();
  let kind: AssetKind;
  let uri = input.uri;

  if (input.kind === "note") {
    kind = "note";
  } else {
    const parsed = parseSource(input.uri);
    if (!parsed.ok) {
      throw new ApiError("source_unparseable", parsed.error.message);
    }
    kind = kindForSource(parsed.source.kind);
    if (parsed.source.kind === "web_page" || parsed.source.kind === "image") {
      await assertSafeUrl(parsed.source.ref);
      uri = parsed.source.ref;
    }
  }

  const [row] = await db
    .insert(assets)
    .values({ id, kind, uri, status: "discovered" })
    .returning();

  if (row === undefined) throw new ApiError("internal", "Asset insert returned no row");
  kickNormalize(id);

  return c.json(assetJson(row), 202);
});

assetRoutes.post("/upload", async (c) => {
  const form = await c.req.formData().catch(() => {
    throw new ApiError("bad_request", "Expected multipart form data");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError("bad_request", "Missing file");
  if (file.size > UPLOAD_LIMIT) throw new ApiError("too_large", "Upload exceeds 25 MB");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffMime(bytes);
  if (!mimeMatches(file.type || undefined, sniffed)) {
    throw new ApiError("bad_request", "Declared type does not match file contents");
  }
  const mime = sniffed ?? (file.type || "application/octet-stream");
  const requested = form.get("kind");
  const kind =
    typeof requested === "string" && requested.length > 0
      ? z.enum(ASSET_KINDS).parse(requested)
      : kindForMime(mime);

  if (kind !== "audio" && kind !== "video" && kind !== "document" && kind !== "image") {
    throw new ApiError("bad_request", "Uploads must be media or documents");
  }

  const id = newAssetId();
  const uri = await storage.put(id, bytes, mime);

  const [row] = await db
    .insert(assets)
    .values({ id, kind, uri, mime, status: "discovered" })
    .returning();

  if (row === undefined) throw new ApiError("internal", "Asset insert returned no row");
  kickNormalize(id);

  return c.json(assetJson(row), 202);
});

assetRoutes.get("/", async (c) => {
  const rows = await db
    .select({ asset: assets, text: assetTexts })
    .from(assets)
    .leftJoin(assetTexts, eq(assets.id, assetTexts.assetId))
    .orderBy(desc(assets.createdAt));

  return c.json({ assets: rows.map((row) => assetJson(row.asset, row.text)) });
});

assetRoutes.get("/:id", async (c) => {
  const id = asAssetId(c.req.param("id"));
  const [row] = await db
    .select({ asset: assets, text: assetTexts })
    .from(assets)
    .leftJoin(assetTexts, eq(assets.id, assetTexts.assetId))
    .where(eq(assets.id, id));

  if (row === undefined) throw new ApiError("not_found", "Unknown asset");
  return c.json(assetDetailJson(row.asset, row.text));
});

function parseRange(header: string | undefined, size: number): { start: number; end: number } | null {
  if (header === undefined || !header.startsWith("bytes=")) return null;
  const spec = header.slice("bytes=".length).split(",")[0]?.trim() ?? "";
  const match = spec.match(/^(\d*)-(\d*)$/);
  if (match === null) return null;

  const rawStart = match[1] ?? "";
  const rawEnd = match[2] ?? "";
  if (rawStart === "" && rawEnd === "") return null;

  if (rawStart === "") {
    const suffix = Number(rawEnd);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd === "" ? size - 1 : Math.min(Number(rawEnd), size - 1);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= size) return null;
  return { start, end };
}

export const media = new Hono();

media.get("/:assetId", async (c) => {
  const id = asAssetId(c.req.param("assetId"));
  const [row] = await db.select().from(assets).where(eq(assets.id, id));
  if (row === undefined) throw new ApiError("not_found", "Unknown asset");

  if (!storage.isLocal(row.uri)) {
    return c.redirect(row.uri, 302);
  }

  const info = await storage.stat(row.uri);
  const requested = c.req.header("range");
  const range = requested === undefined ? null : parseRange(requested, info.size);

  if (requested !== undefined && range === null) {
    return c.body(null, 416, { "content-range": `bytes */${info.size}` });
  }

  const slice =
    range === null
      ? await storage.open(row.uri)
      : await storage.open(row.uri, range.start, range.end);

  const headers: Record<string, string> = {
    "content-type": row.mime ?? info.mime,
    "accept-ranges": "bytes",
    "content-length": String(slice.size),
  };

  if (range !== null) {
    headers["content-range"] = `bytes ${slice.start}-${slice.end}/${info.size}`;
  }

  return c.body(slice.stream, range === null ? 200 : 206, headers);
});
