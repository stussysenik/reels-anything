import { describe, expect, test } from "bun:test";
import {
  type SlideInterval,
  type SourceRanges,
  validateCoverPartition,
  validateExtract,
  validateRange,
  validateRangeSet,
} from "../src/ranges";

const timeBounds = { unit: "time" as const, max: 1000 };

describe("validateRange", () => {
  test("accepts a valid range", () => {
    expect(validateRange({ start: 0, end: 100, unit: "time" }, timeBounds)).toHaveLength(0);
  });

  test("rejects empty, negative, fractional, out of bounds", () => {
    const codes = validateRange({ start: 10, end: 10, unit: "time" }, timeBounds).map((i) => i.code);
    expect(codes).toContain("empty");

    expect(validateRange({ start: -1, end: 10, unit: "time" }, timeBounds).map((i) => i.code)).toContain(
      "negative",
    );
    expect(validateRange({ start: 0.5, end: 10, unit: "time" }, timeBounds).map((i) => i.code)).toContain(
      "non_integer",
    );
    expect(validateRange({ start: 0, end: 1001, unit: "time" }, timeBounds).map((i) => i.code)).toContain(
      "out_of_bounds",
    );
  });

  test("rejects unit mismatch", () => {
    expect(validateRange({ start: 0, end: 10, unit: "page" }, timeBounds).map((i) => i.code)).toContain(
      "unit_mismatch",
    );
  });
});

describe("validateRangeSet", () => {
  test("rejects overlapping ranges", () => {
    const source: SourceRanges = {
      assetId: "a",
      ranges: [
        { start: 0, end: 100, unit: "time" },
        { start: 90, end: 200, unit: "time" },
      ],
    };
    expect(validateRangeSet(source, timeBounds).map((i) => i.code)).toContain("overlap");
  });

  test("accepts adjacent ranges", () => {
    const source: SourceRanges = {
      assetId: "a",
      ranges: [
        { start: 0, end: 100, unit: "time" },
        { start: 100, end: 200, unit: "time" },
      ],
    };
    expect(validateRangeSet(source, timeBounds)).toHaveLength(0);
  });
});

const source: SourceRanges = { assetId: "a", ranges: [{ start: 0, end: 100, unit: "time" }] };

const slide = (start: number, end: number): SlideInterval => ({
  assetId: "a",
  start,
  end,
  unit: "time",
});

describe("validateCoverPartition", () => {
  test("a gapless partition passes", () => {
    expect(validateCoverPartition([slide(0, 40), slide(40, 100)], [source])).toHaveLength(0);
  });

  test("a gap fails", () => {
    const codes = validateCoverPartition([slide(0, 40), slide(60, 100)], [source]).map((i) => i.code);
    expect(codes).toContain("gap");
  });

  test("an overlap fails", () => {
    const codes = validateCoverPartition([slide(0, 60), slide(50, 100)], [source]).map((i) => i.code);
    expect(codes).toContain("overlap");
  });

  test("a slide outside every range fails", () => {
    const codes = validateCoverPartition([slide(0, 100), slide(150, 200)], [source]).map((i) => i.code);
    expect(codes).toContain("outside");
  });

  test("a short cover fails", () => {
    const codes = validateCoverPartition([slide(0, 90)], [source]).map((i) => i.code);
    expect(codes).toContain("gap");
  });
});

describe("validateExtract", () => {
  test("subset within budget passes", () => {
    expect(validateExtract([slide(0, 30), slide(60, 90)], [source], 100)).toHaveLength(0);
  });

  test("over budget fails", () => {
    const codes = validateExtract([slide(0, 60), slide(60, 100)], [source], 90).map((i) => i.code);
    expect(codes).toContain("over_budget");
  });

  test("outside the range fails", () => {
    const codes = validateExtract([slide(90, 120)], [source], 100).map((i) => i.code);
    expect(codes).toContain("outside");
  });

  test("page units are unsupported in extract v0", () => {
    const pageSource: SourceRanges = {
      assetId: "p",
      ranges: [{ start: 0, end: 10, unit: "page" }],
    };
    const pageSlide: SlideInterval = { assetId: "p", start: 0, end: 2, unit: "page" };
    const codes = validateExtract([pageSlide], [pageSource], 100).map((i) => i.code);
    expect(codes).toContain("unsupported_unit");
  });
});
