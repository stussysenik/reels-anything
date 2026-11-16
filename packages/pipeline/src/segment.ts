import type { FeedSpec, ParseAnchor, Range, RangeUnit } from "@reels/core";

export type SegmentSource = {
  assetId: string;
  ranges: Range[];
  text: string;
  anchors: ParseAnchor[];
};

export type Segment = {
  assetId: string;
  start: number;
  end: number;
  unit: RangeUnit;
  text: string;
  anchors: ParseAnchor[];
};

export const COVER_TARGET_MS = 30_000;
export const COVER_MIN_MS = 15_000;
export const COVER_MAX_MS = 60_000;
const SNAP_RATIO = 0.2;

type AnchorBlock = { anchor: ParseAnchor; text: string };

export function anchorBlocks(source: SegmentSource): AnchorBlock[] {
  const blocks = source.text.split(/\n\s*\n/).map((block) => block.trim());
  return source.anchors.map((anchor, index) => ({
    anchor,
    text: blocks[index] ?? blocks.at(-1) ?? source.text,
  }));
}

const isTimeEntry = (entry: AnchorBlock): entry is AnchorBlock & { anchor: { t0: number; t1: number } } =>
  entry.anchor.t0 !== undefined && entry.anchor.t1 !== undefined;

function slideText(entries: AnchorBlock[]): string {
  return entries.map((entry) => entry.text).join(" ").replace(/\s+/g, " ").trim();
}

const nearest = (values: number[], target: number): number | undefined =>
  [...values].sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0];

/**
 * Boundaries land on the end of an utterance whenever possible. A cut through
 * the middle of an utterance would leave an anchor straddling two slides, so a
 * long utterance gets one long slide rather than a clean-looking wrong one.
 */
function snapBoundary(ends: number[], cursor: number, rangeEnd: number, target: number): number {
  const snap = COVER_TARGET_MS * SNAP_RATIO;
  const windowed = ends.filter(
    (end) =>
      end > cursor + COVER_MIN_MS &&
      end < rangeEnd &&
      end <= cursor + COVER_MAX_MS &&
      end >= target - snap &&
      end <= target + snap,
  );
  const inWindow = nearest(windowed, target);
  if (inWindow !== undefined) return inWindow;

  const legal = ends.filter(
    (end) => end > cursor + COVER_MIN_MS && end < rangeEnd,
  );
  return nearest(legal, target) ?? target;
}

function fixTail(boundaries: number[], ends: number[]): number[] {
  if (boundaries.length < 3) return boundaries;
  const last = boundaries.at(-1);
  const previous = boundaries.at(-2);
  const before = boundaries.at(-3);
  if (last === undefined || previous === undefined || before === undefined) return boundaries;
  if (last - previous >= COVER_MIN_MS) return boundaries;

  const combined = last - before;
  const withoutPrevious = boundaries.slice(0, -2);
  if (combined <= COVER_MAX_MS) return [...withoutPrevious, last];
  const middle = nearest(
    ends.filter((end) => end > before && end < last),
    before + combined / 2,
  );
  return middle === undefined ? [...withoutPrevious, last] : [...withoutPrevious, middle, last];
}

function coverTime(source: SegmentSource, range: Range): Segment[] {
  // Overlap, not containment: a trimmed range may start or end inside an
  // utterance, and the per-slide clipping below puts it back in bounds.
  const entries = anchorBlocks(source).filter(
    (entry) =>
      isTimeEntry(entry) &&
      entry.anchor.t1 > range.start &&
      entry.anchor.t0 < range.end,
  );

  const ends = entries
    .flatMap((entry) => (isTimeEntry(entry) ? [Math.min(entry.anchor.t1, range.end)] : []))
    .filter((end) => end > range.start);
  const boundaries = [range.start];
  let cursor = range.start;

  while (range.end - cursor > COVER_TARGET_MS) {
    const chosen = snapBoundary(ends, cursor, range.end, cursor + COVER_TARGET_MS);
    boundaries.push(chosen);
    cursor = chosen;
  }

  boundaries.push(range.end);
  const fixed = fixTail(boundaries, ends);

  const segments: Segment[] = [];
  for (let index = 1; index < fixed.length; index += 1) {
    const start = fixed[index - 1];
    const end = fixed[index];
    if (start === undefined || end === undefined || end <= start) continue;
    const contained = entries.filter(
      (entry) => isTimeEntry(entry) && entry.anchor.t0 >= start && entry.anchor.t1 <= end,
    );
    // A range that starts or ends inside an utterance (a trim) has no fully
    // contained entry; clip the overlapping one to the slide instead.
    const clipped = entries.flatMap((entry) => {
      if (!isTimeEntry(entry) || entry.anchor.t1 <= start || entry.anchor.t0 >= end) return [];
      return [
        {
          ...entry,
          anchor: {
            ...entry.anchor,
            t0: Math.max(entry.anchor.t0, start),
            t1: Math.min(entry.anchor.t1, end),
          },
        },
      ];
    });
    const inside = contained.length > 0 ? contained : clipped;
    segments.push({
      assetId: source.assetId,
      start,
      end,
      unit: "time",
      text: slideText(inside),
      anchors: inside.map((entry) => entry.anchor),
    });
  }
  return segments;
}

function coverPages(source: SegmentSource, range: Range): Segment[] {
  const entries = anchorBlocks(source).filter((entry) => entry.anchor.page !== undefined);
  const segments: Segment[] = [];
  let previousText = "";

  for (let page = range.start; page < range.end; page += 1) {
    const inside = entries.filter((entry) => entry.anchor.page === page);
    const text = slideText(inside) || previousText;
    previousText = text;
    segments.push({
      assetId: source.assetId,
      start: page,
      end: page + 1,
      unit: "page",
      text,
      anchors: inside.length > 0 ? inside.map((entry) => entry.anchor) : [{ page }],
    });
  }
  return segments;
}

function coverBuild(sources: SegmentSource[]): Segment[] {
  return sources.flatMap((source) =>
    [...source.ranges]
      .sort((a, b) => a.start - b.start)
      .flatMap((range) => (range.unit === "page" ? coverPages(source, range) : coverTime(source, range))),
  );
}

function overlaps(selected: Segment[], candidate: Segment): boolean {
  return selected.some(
    (segment) =>
      segment.assetId === candidate.assetId &&
      segment.unit === candidate.unit &&
      candidate.start < segment.end &&
      segment.start < candidate.end,
  );
}

/**
 * Extract selection is deterministic and model-free: the first and last anchor
 * of every range are included, then evenly stratified middle anchors until the
 * budget is spent. Omissions are visible as the gap between selected and total.
 */
function extractBuild(sources: SegmentSource[], budgetMs: number): Segment[] {
  const selected: Segment[] = [];
  let used = 0;

  const attempt = (source: SegmentSource, entry: AnchorBlock): void => {
    if (!isTimeEntry(entry)) return;
    const span = entry.anchor.t1 - entry.anchor.t0;
    if (span <= 0 || used + span > budgetMs) return;
    const candidate: Segment = {
      assetId: source.assetId,
      start: entry.anchor.t0,
      end: entry.anchor.t1,
      unit: "time",
      text: entry.text,
      anchors: [entry.anchor],
    };
    if (overlaps(selected, candidate)) return;
    selected.push(candidate);
    used += span;
  };

  for (const source of sources) {
    for (const range of [...source.ranges].sort((a, b) => a.start - b.start)) {
      if (range.unit !== "time") continue;
      const entries = anchorBlocks(source).filter(
        (entry) =>
          isTimeEntry(entry) &&
          entry.anchor.t0 >= range.start &&
          entry.anchor.t1 <= range.end,
      );
      if (entries.length === 0) continue;

      const first = entries[0];
      const last = entries.at(-1);
      if (first !== undefined) attempt(source, first);
      if (last !== undefined && last !== first) attempt(source, last);

      const middle = entries.slice(1, -1);
      if (middle.length > 0 && used < budgetMs) {
        const average = Math.max(
          1,
          middle.reduce((total, entry) => total + (isTimeEntry(entry) ? entry.anchor.t1 - entry.anchor.t0 : 0), 0) /
            middle.length,
        );
        const slots = Math.min(middle.length, Math.max(1, Math.floor((budgetMs - used) / average)));
        const order = Array.from({ length: slots }, (_, index) =>
          middle[Math.floor(((index + 0.5) * middle.length) / slots)],
        );
        for (const entry of order) {
          if (entry !== undefined) attempt(source, entry);
        }
      }
    }
  }

  return selected.sort((a, b) => (a.assetId === b.assetId ? a.start - b.start : 0));
}

export function segmentBuild(spec: FeedSpec, sources: SegmentSource[]): Segment[] {
  return spec.mode === "cover" ? coverBuild(sources) : extractBuild(sources, spec.budgetMs ?? 0);
}

export function selectionStats(
  segments: Array<{ unit: RangeUnit; start: number; end: number }>,
  sources: Array<{ ranges: Range[] }>,
): { selectedMs: number; totalMs: number } {
  const selectedMs = segments
    .filter((segment) => segment.unit === "time")
    .reduce((total, segment) => total + (segment.end - segment.start), 0);
  const totalMs = sources
    .flatMap((source) => source.ranges)
    .filter((range) => range.unit === "time")
    .reduce((total, range) => total + (range.end - range.start), 0);
  return { selectedMs, totalMs };
}
