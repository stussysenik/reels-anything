import { contentKey, type ParseAnchor } from "@reels/core";
import type { AssetRow, NormalizedAsset } from "../adapters";
import { NormalizeError } from "../errors";

export const NOTE_EXTRACTOR = "note";
export const NOTE_EXTRACTOR_VERSION = "1";

export function paragraphAnchors(paragraphs: string[]): ParseAnchor[] {
  return paragraphs.map((_, line) => ({ line }));
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

export function normalizeNote(asset: AssetRow): NormalizedAsset {
  const paragraphs = splitParagraphs(asset.uri);
  if (paragraphs.length === 0) {
    throw new NormalizeError("no_text", "Note has no text");
  }
  const text = paragraphs.join("\n\n");
  return {
    text,
    anchors: paragraphAnchors(paragraphs),
    durationMs: null,
    pageCount: null,
    contentKey: contentKey(text),
    extractor: NOTE_EXTRACTOR,
    extractorVersion: NOTE_EXTRACTOR_VERSION,
  };
}
