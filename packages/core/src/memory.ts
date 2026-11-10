import type { MemoryState } from "./states";

export const MEMORY_LADDER_DAYS = [1, 3, 7, 21, 60] as const;
export const DAY_MS = 86_400_000;

export const MEMORY_EVENTS = ["covered", "skipped"] as const;
export type MemoryEvent = (typeof MEMORY_EVENTS)[number];

export type MemoryAdvance = {
  step: number;
  dueAt: number;
  state: MemoryState;
};

const clampStep = (step: number): number =>
  Math.min(Math.max(Math.round(step), 0), MEMORY_LADDER_DAYS.length - 1);

/**
 * Fixed spaced-repetition ladder. A new record starts at step 0 with a one-day
 * due date; each later covering moves one rung (3, 7, 21, 60 days). The terminal
 * rung is retained forever; a skip defers one day without moving the rung.
 */
export function advance(step: number, event: MemoryEvent, now = Date.now()): MemoryAdvance {
  const current = clampStep(step);
  if (event === "skipped") {
    return {
      step: current,
      dueAt: now + DAY_MS,
      state: current === MEMORY_LADDER_DAYS.length - 1 ? "retained" : "learning",
    };
  }
  const next = Math.min(current + 1, MEMORY_LADDER_DAYS.length - 1);
  return {
    step: next,
    dueAt: now + MEMORY_LADDER_DAYS[next]! * DAY_MS,
    state: next === MEMORY_LADDER_DAYS.length - 1 ? "retained" : "learning",
  };
}

export function initialMemory(now = Date.now()): MemoryAdvance {
  return { step: 0, dueAt: now + MEMORY_LADDER_DAYS[0]! * DAY_MS, state: "new" };
}
