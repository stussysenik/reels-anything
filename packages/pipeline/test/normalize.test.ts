import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { LECTURE_DURATION_MS, LECTURE_TEXT } from "../fixtures/lecture";
import { ARTICLE_HTML } from "../fixtures/article";
import {
  IMAGE_DURATION_MS,
  NormalizeError,
  createMockTranscriber,
  normalizeAsset,
  normalizeYouTube,
  type AssetRow,
  type Storage,
} from "../src";

const pdfPath = fileURLToPath(new URL("../fixtures/article.pdf", import.meta.url));

const emptyStorage: Storage = {
  put: async () => "local:test",
  stat: async () => ({ size: 0, mime: "application/octet-stream" }),
  open: async () => new Blob([]).stream(),
};

const bytesStorage = (bytes: Uint8Array): Storage => ({
  put: async () => "local:test",
  stat: async () => ({ size: bytes.byteLength, mime: "application/octet-stream" }),
  open: async () => new Blob([bytes as BlobPart]).stream(),
});

const asset = (overrides: Partial<AssetRow> & Pick<AssetRow, "kind" | "uri">): AssetRow => ({
  id: "01TESTASSET0000000000000000",
  mime: null,
  durationMs: null,
  ...overrides,
});

describe("normalizeAsset", () => {
  test("note splits paragraphs and anchors every line", async () => {
    const result = await normalizeAsset(
      asset({ kind: "note", uri: "First paragraph.\n\nSecond paragraph.\n\nThird paragraph." }),
      { storage: emptyStorage },
    );

    expect(result.text).toBe("First paragraph.\n\nSecond paragraph.\n\nThird paragraph.");
    expect(result.anchors.map((anchor) => anchor.line)).toEqual([0, 1, 2]);
    expect(result.anchors[0]?.t0).toBe(0);
    expect(result.contentKey).toStartWith("sha256:");
    expect(result.durationMs).toBeGreaterThan(0);
  });

  test("article URL normalizes to paragraphs with line anchors", async () => {
    const result = await normalizeAsset(
      asset({ kind: "web", uri: "https://fixture.example/clock" }),
      {
        storage: emptyStorage,
        fetchHtml: async () => ARTICLE_HTML,
      },
    );

    expect(result.anchors.length).toBeGreaterThanOrEqual(6);
    expect(result.anchors.every((anchor) => typeof anchor.line === "number")).toBe(true);
    expect(result.text).toContain("harbour wall at Saint-Malo");
    expect(result.text).toContain("good enough to enter in a log");
    expect(result.extractor).toBe("readability");
  });

  test("PDF normalizes per page with page anchors", async () => {
    const bytes = new Uint8Array(await readFile(pdfPath));
    const result = await normalizeAsset(
      asset({ kind: "document", uri: "local:article", mime: "application/pdf" }),
      { storage: bytesStorage(bytes) },
    );

    expect(result.pageCount).toBe(2);
    expect(result.anchors).toEqual([{ page: 0 }, { page: 1 }]);
    expect(result.text).toContain("harbour wall at Saint-Malo");
    expect(result.text).toContain("conversation between a swinging weight");
    expect(result.durationMs).toBeNull();
  });

  test("a document URL normalizes through the fetcher", async () => {
    const bytes = new Uint8Array(await readFile(pdfPath));
    const result = await normalizeAsset(
      asset({
        kind: "document",
        uri: "https://fixture.example/article.pdf",
        mime: "application/pdf",
      }),
      { storage: emptyStorage, fetchPdf: async () => bytes },
    );

    expect(result.pageCount).toBe(2);
    expect(result.anchors).toEqual([{ page: 0 }, { page: 1 }]);
    expect(result.text).toContain("harbour wall at Saint-Malo");
  });

  test("an explicit transcriber normalizes with segment timestamps", async () => {
    const result = await normalizeAsset(
      asset({ kind: "audio", uri: "local:lecture", mime: "audio/wav" }),
      { storage: emptyStorage, transcriber: createMockTranscriber() },
    );

    expect(result.text).toBe(LECTURE_TEXT);
    expect(result.anchors).toHaveLength(94);
    expect(result.anchors[0]).toEqual({ t0: 0, t1: 30_000 });
    expect(result.durationMs).toBe(LECTURE_DURATION_MS);
  });

  test("media without a transcript still becomes a timed reel", async () => {
    const result = await normalizeAsset(
      asset({
        kind: "video",
        uri: "local:clip",
        label: "Harbour at dusk",
        mime: "video/mp4",
        durationMs: 60_000,
      }),
      { storage: emptyStorage },
    );

    expect(result.text).toContain("Harbour at dusk");
    expect(result.anchors).toEqual([
      { t0: 0, t1: 30_000 },
      { t0: 30_000, t1: 60_000 },
    ]);
    expect(result.durationMs).toBe(60_000);
    expect(result.extractor).toBe("timeline");
  });

  test("media with an unknown duration gets one default reel", async () => {
    const result = await normalizeAsset(
      asset({ kind: "audio", uri: "local:clip", label: "Voice memo" }),
      { storage: emptyStorage },
    );

    expect(result.anchors).toHaveLength(1);
    expect(result.anchors[0]).toEqual({ t0: 0, t1: 30_000 });
    expect(result.durationMs).toBe(30_000);
  });

  test("a YouTube video without captions fails with no_transcript", async () => {
    const failure = normalizeYouTube(
      asset({ kind: "video", uri: "https://www.youtube.com/watch?v=abcdefghijk" }),
      { fetchTranscript: async () => [] },
    );

    await expect(failure).rejects.toBeInstanceOf(NormalizeError);
    await failure.catch((error: NormalizeError) => {
      expect(error.code).toBe("no_transcript");
    });
  });

  test("an image becomes a single visual slide with a finite extent", async () => {
    const result = await normalizeAsset(
      asset({
        kind: "image",
        uri: "https://fixture.example/photo.jpg",
        label: "Tide chart",
      }),
      { storage: emptyStorage },
    );

    expect(result.text).toBe("Tide chart");
    expect(result.anchors).toEqual([{ t0: 0, t1: IMAGE_DURATION_MS }]);
    expect(result.durationMs).toBe(IMAGE_DURATION_MS);
    expect(result.extractor).toBe("image");
  });
});
