import { describe, expect, test } from "bun:test";
import { DAY_MS, advance, initialMemory, MEMORY_LADDER_DAYS } from "../src/memory";

const NOW = 1_700_000_000_000;

describe("memory ladder", () => {
  test("new record is due after one day", () => {
    expect(initialMemory(NOW)).toEqual({ step: 0, dueAt: NOW + DAY_MS, state: "new" });
  });

  test("each rung moves to the next interval", () => {
    expect(advance(0, "covered", NOW)).toEqual({
      step: 1,
      dueAt: NOW + 3 * DAY_MS,
      state: "learning",
    });
    expect(advance(1, "covered", NOW)).toEqual({
      step: 2,
      dueAt: NOW + 7 * DAY_MS,
      state: "learning",
    });
    expect(advance(2, "covered", NOW)).toEqual({
      step: 3,
      dueAt: NOW + 21 * DAY_MS,
      state: "learning",
    });
    expect(advance(3, "covered", NOW)).toEqual({
      step: 4,
      dueAt: NOW + 60 * DAY_MS,
      state: "retained",
    });
  });

  test("terminal rung is retained", () => {
    expect(advance(4, "covered", NOW)).toEqual({
      step: MEMORY_LADDER_DAYS.length - 1,
      dueAt: NOW + 60 * DAY_MS,
      state: "retained",
    });
  });

  test("skip defers one day without moving the rung", () => {
    expect(advance(2, "skipped", NOW)).toEqual({
      step: 2,
      dueAt: NOW + DAY_MS,
      state: "learning",
    });
  });

  test("out-of-range steps clamp to the ladder", () => {
    expect(advance(-3, "covered", NOW).step).toBe(1);
    expect(advance(99, "covered", NOW)).toEqual({
      step: 4,
      dueAt: NOW + 60 * DAY_MS,
      state: "retained",
    });
  });
});
