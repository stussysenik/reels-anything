export const RANGE_UNITS = ["time", "page"] as const;
export type RangeUnit = (typeof RANGE_UNITS)[number];

export type Range = {
  start: number;
  end: number;
  unit: RangeUnit;
};

export type Bounds = {
  unit: RangeUnit;
  max: number;
};

export type SlideInterval = {
  assetId: string;
  start: number;
  end: number;
  unit: RangeUnit;
};

export type SourceRanges = {
  assetId: string;
  ranges: Range[];
};

export type RangeIssueCode =
  | "empty"
  | "negative"
  | "non_integer"
  | "unit_mismatch"
  | "out_of_bounds"
  | "overlap"
  | "gap"
  | "outside"
  | "over_budget"
  | "unsupported_unit";

export type RangeIssue = {
  code: RangeIssueCode;
  message: string;
  assetId?: string;
};

const issue = (code: RangeIssueCode, message: string, assetId?: string): RangeIssue => ({
  code,
  message,
  ...(assetId === undefined ? {} : { assetId }),
});

export function validateRange(range: Range, bounds: Bounds): RangeIssue[] {
  const issues: RangeIssue[] = [];
  if (range.unit !== bounds.unit) {
    issues.push(issue("unit_mismatch", `range unit ${range.unit} does not match bounds unit ${bounds.unit}`));
  }
  if (range.start < 0 || range.end < 0) {
    issues.push(issue("negative", "range values must be non-negative"));
  }
  if (!Number.isInteger(range.start) || !Number.isInteger(range.end)) {
    issues.push(issue("non_integer", "range values must be integers in the asset's native unit"));
  }
  if (range.end <= range.start) {
    issues.push(issue("empty", "range end must be greater than start"));
  }
  if (range.end > bounds.max) {
    issues.push(issue("out_of_bounds", `range end ${range.end} exceeds asset max ${bounds.max}`));
  }
  return issues;
}

export function validateRangeSet(source: SourceRanges, bounds: Bounds): RangeIssue[] {
  const issues: RangeIssue[] = source.ranges.flatMap((range) =>
    validateRange(range, bounds).map((entry) => ({ ...entry, assetId: source.assetId })),
  );

  const sorted = [...source.ranges].sort((a, b) => a.start - b.start);
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const current = sorted[index];
    if (previous === undefined || current === undefined) continue;
    if (current.start < previous.end) {
      issues.push(
        issue(
          "overlap",
          `ranges overlap at ${current.start}: ${previous.start}-${previous.end} and ${current.start}-${current.end}`,
          source.assetId,
        ),
      );
    }
  }
  return issues;
}

const inRange = (slide: SlideInterval, range: Range): boolean =>
  slide.unit === range.unit && slide.start >= range.start && slide.end <= range.end;

const byAsset = (slides: SlideInterval[]): Map<string, SlideInterval[]> => {
  const map = new Map<string, SlideInterval[]>();
  for (const slide of slides) {
    const list = map.get(slide.assetId) ?? [];
    list.push(slide);
    map.set(slide.assetId, list);
  }
  return map;
};

export function validateSlidePlacement(
  slides: SlideInterval[],
  sources: SourceRanges[],
): RangeIssue[] {
  const issues: RangeIssue[] = [];
  const rangesByAsset = new Map<string, Range[]>();
  for (const source of sources) {
    rangesByAsset.set(source.assetId, source.ranges);
  }

  for (const slide of slides) {
    const ranges = rangesByAsset.get(slide.assetId);
    if (!ranges || !ranges.some((range) => inRange(slide, range))) {
      issues.push(
        issue("outside", `slide ${slide.start}-${slide.end} is outside every selected range`, slide.assetId),
      );
    }
  }

  const grouped = byAsset(slides);
  for (const [assetId, list] of grouped) {
    const sorted = [...list].sort((a, b) => a.start - b.start);
    for (let index = 1; index < sorted.length; index += 1) {
      const previous = sorted[index - 1];
      const current = sorted[index];
      if (previous === undefined || current === undefined) continue;
      if (current.start < previous.end) {
        issues.push(
          issue("overlap", `slides overlap at ${current.start}`, assetId),
        );
      }
    }
  }
  return issues;
}

export function validateCoverPartition(
  slides: SlideInterval[],
  sources: SourceRanges[],
): RangeIssue[] {
  const issues = validateSlidePlacement(slides, sources);
  for (const source of sources) {
    const list = [...(byAsset(slides).get(source.assetId) ?? [])].sort((a, b) => a.start - b.start);
    const ranges = [...source.ranges].sort((a, b) => a.start - b.start);
    let cursor = 0;

    for (const range of ranges) {
      while (cursor < list.length) {
        const slide = list[cursor];
        if (slide === undefined || slide.end <= range.start) {
          cursor += 1;
          continue;
        }
        break;
      }

      const first = list[cursor];
      if (first === undefined || first.start !== range.start) {
        issues.push(
          issue("gap", `range ${range.start}-${range.end} does not start at its first slide`, source.assetId),
        );
        continue;
      }

      let coveredUntil = range.start;
      let probe = cursor;
      while (probe < list.length) {
        const slide = list[probe];
        if (slide === undefined || slide.start >= range.end) break;
        if (slide.start !== coveredUntil) {
          issues.push(
            issue(
              "gap",
              `range ${range.start}-${range.end} has a gap before slide at ${slide.start}`,
              source.assetId,
            ),
          );
          break;
        }
        coveredUntil = slide.end;
        probe += 1;
      }

      if (coveredUntil !== range.end) {
        issues.push(
          issue(
            "gap",
            `range ${range.start}-${range.end} is covered only to ${coveredUntil}`,
            source.assetId,
          ),
        );
      }
    }
  }
  return issues;
}

export function validateExtract(
  slides: SlideInterval[],
  sources: SourceRanges[],
  budgetMs: number,
): RangeIssue[] {
  const issues = validateSlidePlacement(slides, sources);
  if (sources.some((source) => source.ranges.some((range) => range.unit !== "time"))) {
    issues.push(issue("unsupported_unit", "extract mode supports time units in v0"));
  }
  const used = slides
    .filter((slide) => slide.unit === "time")
    .reduce((total, slide) => total + (slide.end - slide.start), 0);
  if (used > budgetMs) {
    issues.push(issue("over_budget", `slides use ${used}ms of a ${budgetMs}ms budget`));
  }
  return issues;
}
