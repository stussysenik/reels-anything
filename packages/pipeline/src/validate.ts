import {
  validateCoverPartition,
  validateExtract,
  type FeedSpec,
  type SourceRanges,
} from "@reels/core";
import { checkAuthored, type AuthoredSlide } from "./author";
import type { Segment } from "./segment";

export type BuildIssue = {
  code: string;
  message: string;
};

function anchorIssue(segment: Segment, index: number): BuildIssue | null {
  if (segment.anchors.length === 0) {
    return { code: "anchor_outside", message: `slide ${index} has no anchors` };
  }

  for (const anchor of segment.anchors) {
    const inside =
      segment.unit === "time"
        ? anchor.t0 !== undefined &&
          anchor.t1 !== undefined &&
          anchor.t0 >= segment.start &&
          anchor.t1 <= segment.end
        : anchor.page !== undefined && anchor.page >= segment.start && anchor.page < segment.end;
    if (!inside) {
      return {
        code: "anchor_outside",
        message: `slide ${index} anchor ${JSON.stringify(anchor)} lies outside ${segment.start}-${segment.end}`,
      };
    }
  }
  return null;
}

export function validateBuild(
  spec: FeedSpec,
  sources: SourceRanges[],
  segments: Segment[],
  authored: AuthoredSlide[],
): BuildIssue[] {
  const intervals = segments.map((segment) => ({
    assetId: segment.assetId,
    start: segment.start,
    end: segment.end,
    unit: segment.unit,
  }));

  const rangeIssues =
    spec.mode === "cover"
      ? validateCoverPartition(intervals, sources)
      : validateExtract(intervals, sources, spec.budgetMs ?? 0);

  const issues: BuildIssue[] = rangeIssues.map((issue) => ({
    code: issue.code,
    message: issue.message,
  }));

  segments.forEach((segment, index) => {
    const slide = authored[index];
    if (slide === undefined) {
      issues.push({ code: "author_contract", message: `slide ${index} is missing` });
      return;
    }
    for (const problem of checkAuthored(slide, segment.text)) {
      issues.push({ code: "author_contract", message: `slide ${index}: ${problem}` });
    }
    const anchorProblem = anchorIssue(segment, index);
    if (anchorProblem !== null) issues.push(anchorProblem);
  });

  return issues;
}
