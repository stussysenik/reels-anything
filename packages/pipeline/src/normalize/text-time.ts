import type { ParseAnchor } from "@reels/core";

/**
 * Text sources have no native clock. v0 gives every paragraph a deterministic
 * spoken-time estimate so one range model (time | page) covers notes, articles,
 * and media; the estimate is part of the extractor version.
 */
export const WORDS_PER_MINUTE = 150;
export const MS_PER_WORD = 60_000 / WORDS_PER_MINUTE;

export function estimateTextDurationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(500, Math.round(words * MS_PER_WORD));
}

export function timedAnchors(paragraphs: string[]): { anchors: ParseAnchor[]; durationMs: number } {
  let cursor = 0;
  const anchors = paragraphs.map((paragraph, line) => {
    const t0 = cursor;
    const t1 = t0 + estimateTextDurationMs(paragraph);
    cursor = t1;
    return { line, t0, t1 };
  });
  return { anchors, durationMs: cursor };
}
