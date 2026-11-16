import { Hono } from "hono";
import { desc, eq, inArray } from "drizzle-orm";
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
import { parseFeedXml, type FeedItem } from "@reels/pipeline";
import { mimeMatches, sniffMime } from "../media-types";
import { probeDurationMs } from "../probe";
import { assetDetailJson, assetJson } from "../serialize";
import { assertSafeUrl, guardedFetch, readCapped } from "../ssrf";
import { storage } from "../storage";

const UPLOAD_LIMIT = 100 * 1024 * 1024;
const MEDIA_KINDS = new Set<AssetKind>(["video", "audio", "document", "image"]);

const MEDIA_EXTENSIONS: Record<string, AssetKind> = {
  pdf: "document",
  mp4: "video",
  m4v: "video",
  mov: "video",
  webm: "video",
  mkv: "video",
  avi: "video",
  ogv: "video",
  mp3: "audio",
  wav: "audio",
  m4a: "audio",
  aac: "audio",
  ogg: "audio",
  oga: "audio",
  flac: "audio",
  opus: "audio",
  aiff: "audio",
};

const TEXT_MIMES = new Set(["text/plain", "text/markdown", "text/x-markdown"]);

const createSchema = z.object({
  uri: z.string().trim().min(1),
  kind: z.enum(ASSET_KINDS).optional(),
});

const feedInputSchema = z.object({
  url: z.string().trim().url().max(2048),
  limit: z.coerce.number().int().min(1).max(25).optional(),
});

const FEED_BODY_LIMIT = 2 * 1024 * 1024;
const FEED_ITEM_LIMIT = 8;

const MEDIA_MIMES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  flac: "audio/flac",
  opus: "audio/ogg",
  aiff: "audio/aiff",
};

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

const baseName = (value: string): string | null => {
  const cleaned = value.trim();
  if (cleaned.length === 0) return null;
  const withoutExtension = cleaned.replace(/\.[a-z0-9]{1,8}$/i, "");
  const spaced = withoutExtension.replace(/[-_]+/g, " ").trim();
  return spaced.length === 0 ? null : spaced.slice(0, 120);
};

const nameFromPath = (value: string): string | null => {
  try {
    const last = new URL(value).pathname.split("/").filter(Boolean).at(-1);
    return last === undefined ? null : baseName(decodeURIComponent(last));
  } catch {
    return null;
  }
};

const hostName = (value: string): string | null => {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

const firstLine = (value: string): string | null => {
  const line = value.split("\n").map((entry) => entry.trim()).find((entry) => entry.length > 0);
  return line === undefined ? null : line.slice(0, 120);
};

const extensionOf = (value: string): string | null => {
  try {
    const last = new URL(value).pathname.split("/").filter(Boolean).at(-1) ?? "";
    return last.includes(".") ? (last.split(".").at(-1)?.toLowerCase() ?? null) : null;
  } catch {
    return null;
  }
};

type AssetDraft = {
  kind: AssetKind;
  uri: string;
  label: string | null;
  mime: string | null;
};

const mimeForUri = (uri: string): string | null => {
  const extension = extensionOf(uri);
  return extension === null ? null : (MEDIA_MIMES[extension] ?? null);
};

const optionalKindForMime = (mime: string): AssetKind | null => {
  try {
    return kindForMime(mime);
  } catch {
    return null;
  }
};

/** One classification path for pasted links and feed items alike. */
async function draftForUri(
  rawUri: string,
  requested?: AssetKind,
  labelHint?: string | null,
): Promise<AssetDraft> {
  const hinted = labelHint?.trim();
  const label = hinted === undefined || hinted.length === 0 ? null : hinted.slice(0, 120);

  if (requested === "note") {
    return { kind: "note", uri: rawUri, label: label ?? firstLine(rawUri), mime: null };
  }

  const parsed = parseSource(rawUri);
  if (!parsed.ok) throw new ApiError("source_unparseable", parsed.error.message);

  const uri = parsed.source.kind === "youtube_video" ? rawUri : parsed.source.ref;
  let kind = kindForSource(parsed.source.kind);

  if (parsed.source.kind === "web_page") {
    const extension = extensionOf(uri);
    const direct = extension === null ? undefined : MEDIA_EXTENSIONS[extension];
    if (direct !== undefined) kind = direct;
  }

  if (parsed.source.kind !== "youtube_video") {
    await assertSafeUrl(uri);
  }

  const fallbackLabel =
    parsed.source.kind === "youtube_video"
      ? "YouTube"
      : kind === "web"
        ? hostName(uri)
        : nameFromPath(uri);

  return { kind, uri, label: label ?? fallbackLabel, mime: mimeForUri(uri) };
}

/** Remote clips probe through range requests; a failure just means no extent yet. */
async function durationFor(draft: AssetDraft): Promise<number | null> {
  if (draft.kind !== "video" && draft.kind !== "audio") return null;
  const parsed = parseSource(draft.uri);
  if (parsed.ok && parsed.source.kind === "youtube_video") return null;
  return probeDurationMs(draft.uri, draft.mime ?? mimeForUri(draft.uri));
}

async function draftForItem(item: FeedItem): Promise<AssetDraft> {
  const enclosureKind =
    item.enclosureType === null ? null : optionalKindForMime(item.enclosureType);

  if (
    item.enclosureUrl !== null &&
    enclosureKind !== null &&
    enclosureKind !== "web" &&
    enclosureKind !== "note"
  ) {
    await assertSafeUrl(item.enclosureUrl);
    return {
      kind: enclosureKind,
      uri: item.enclosureUrl,
      label: item.title.slice(0, 120),
      mime: item.enclosureType,
    };
  }

  if (item.link === null) throw new ApiError("source_unparseable", "Feed item has no link");
  return draftForUri(item.link, undefined, item.title);
}

export const assetRoutes = new Hono();

assetRoutes.post("/", async (c) => {
  const input = await readJson(c, createSchema);
  const draft = await draftForUri(input.uri, input.kind);
  const [known] = await db.select().from(assets).where(eq(assets.uri, draft.uri));

  // Re-adding a link is a refresh, not a duplicate: a failed source retries and
  // picks up the current classifier, and media added while probing was not
  // available gains its real extent. A settled source is returned as it is.
  const durationMs = await durationFor(draft);
  const mediaKind = draft.kind === "video" || draft.kind === "audio";
  const drifted =
    mediaKind &&
    durationMs !== null &&
    Math.abs((known?.durationMs ?? 0) - durationMs) > 1_000;

  if (known !== undefined && known.status !== "failed" && !drifted) {
    return c.json(assetJson(known), known.status === "ready" ? 200 : 202);
  }
  if (known !== undefined) {
    const [row] = await db
      .update(assets)
      .set({
        kind: draft.kind,
        label: draft.label ?? known.label,
        mime: draft.mime ?? known.mime,
        durationMs: durationMs ?? known.durationMs,
        status: "discovered",
        error: null,
      })
      .where(eq(assets.id, known.id))
      .returning();
    kickNormalize(known.id);
    return c.json(assetJson(row ?? known), 202);
  }

  const id = newAssetId();
  const [row] = await db
    .insert(assets)
    .values({
      id,
      kind: draft.kind,
      label: draft.label,
      uri: draft.uri,
      mime: draft.mime,
      durationMs,
      status: "discovered",
    })
    .returning();

  if (row === undefined) throw new ApiError("internal", "Asset insert returned no row");
  kickNormalize(id);

  return c.json(assetJson(row), 202);
});

/**
 * RSS and Atom are the real-feed entry point: one URL brings the newest items
 * into the library as ordinary sources, so they can be reels like anything else.
 */
assetRoutes.post("/feed", async (c) => {
  const input = await readJson(c, feedInputSchema);
  const { response } = await guardedFetch(input.url);
  if (!response.ok) {
    throw new ApiError("normalize_failed", `Feed returned ${response.status}`);
  }

  const xml = new TextDecoder("utf-8", { fatal: false }).decode(
    await readCapped(response, FEED_BODY_LIMIT),
  );
  const parsed = parseFeedXml(xml, input.url);
  if (parsed.items.length === 0) {
    throw new ApiError("source_unparseable", "That URL is not an RSS or Atom feed");
  }

  const items = parsed.items.slice(0, input.limit ?? FEED_ITEM_LIMIT);
  const drafts: AssetDraft[] = [];
  for (const item of items) {
    try {
      drafts.push(await draftForItem(item));
    } catch {
      // One unsafe or unreadable item must not lose the rest of the feed.
    }
  }
  if (drafts.length === 0) {
    throw new ApiError("source_unparseable", "The feed had no usable items");
  }

  const existing = await db
    .select()
    .from(assets)
    .where(inArray(assets.uri, drafts.map((draft) => draft.uri)));
  const known = new Map(existing.map((row) => [row.uri, row]));

  const rows = [];
  for (const draft of drafts) {
    const found = known.get(draft.uri);
    if (found !== undefined) {
      if (found.status === "failed") {
        await db
          .update(assets)
          .set({ status: "discovered", error: null })
          .where(eq(assets.id, found.id));
        kickNormalize(found.id);
      }
      rows.push(found);
      continue;
    }

    const id = newAssetId();
    const durationMs = await durationFor(draft);
    const [row] = await db
      .insert(assets)
      .values({
        id,
        kind: draft.kind,
        label: draft.label,
        uri: draft.uri,
        mime: draft.mime,
        durationMs,
        status: "discovered",
      })
      .returning();
    if (row === undefined) continue;

    known.set(row.uri, row);
    rows.push(row);
    kickNormalize(id);
  }

  return c.json(
    {
      feed: { url: input.url, title: parsed.title },
      assets: rows.map((row) => assetJson(row)),
      skipped: items.length - drafts.length,
    },
    201,
  );
});

assetRoutes.post("/upload", async (c) => {
  const form = await c.req.formData().catch(() => {
    throw new ApiError("bad_request", "Expected multipart form data");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError("bad_request", "Missing file");
  if (file.size > UPLOAD_LIMIT) throw new ApiError("too_large", "Upload exceeds 100 MB");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffMime(bytes);
  if (!mimeMatches(file.type || undefined, sniffed)) {
    throw new ApiError("bad_request", "Declared type does not match file contents");
  }
  const mime = sniffed ?? (file.type || "application/octet-stream");
  const requested = form.get("kind");
  const kind: AssetKind | null =
    typeof requested === "string" && requested.length > 0
      ? z.enum(ASSET_KINDS).parse(requested)
      : null;
  const label = baseName(file.name);
  const id = newAssetId();

  // A text file becomes a note: there is no reason to store its bytes twice.
  if (kind === null && TEXT_MIMES.has(mime)) {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes).trim();
    if (text.length === 0) throw new ApiError("bad_request", "Text file is empty");
    const [row] = await db
      .insert(assets)
      .values({ id, kind: "note", label, uri: text, mime, status: "discovered" })
      .returning();
    if (row === undefined) throw new ApiError("internal", "Asset insert returned no row");
    kickNormalize(id);
    return c.json(assetJson(row), 202);
  }

  const resolved = kind ?? kindForMime(mime);
  if (!MEDIA_KINDS.has(resolved)) {
    throw new ApiError("bad_request", "Uploads must be media, documents, or text");
  }

  const uri = await storage.put(id, bytes, mime);
  const probed = await probeDurationMs(uri, mime);
  const durationRaw = form.get("durationMs");
  const clientDuration =
    typeof durationRaw === "string" && durationRaw.length > 0 ? Number(durationRaw) : null;
  const durationMs =
    probed ??
    (clientDuration !== null && Number.isFinite(clientDuration) && clientDuration > 0
      ? Math.round(clientDuration)
      : null);

  const [row] = await db
    .insert(assets)
    .values({ id, kind: resolved, label, uri, mime, durationMs, status: "discovered" })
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

media.on(["GET", "HEAD"], "/:assetId", async (c) => {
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

  const headers: Record<string, string> = {
    "content-type": row.mime ?? info.mime,
    "accept-ranges": "bytes",
    "content-length": String(range === null ? info.size : range.end - range.start + 1),
  };

  if (range !== null) {
    headers["content-range"] = `bytes ${range.start}-${range.end}/${info.size}`;
  }

  if (c.req.method === "HEAD") {
    return c.body(null, range === null ? 200 : 206, headers);
  }

  const slice =
    range === null
      ? await storage.open(row.uri)
      : await storage.open(row.uri, range.start, range.end);

  return c.body(slice.stream, range === null ? 200 : 206, headers);
});
