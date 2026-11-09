import { describe, expect, test } from "bun:test";
import {
  ASSET_TRANSITIONS,
  BUILD_TRANSITIONS,
  canTransition,
  isTerminal,
  SESSION_BUILD,
  SLIDE_TRANSITIONS,
} from "../src/states";

describe("transitions", () => {
  test("asset lifecycle", () => {
    expect(canTransition(ASSET_TRANSITIONS, "discovered", "fetching")).toBe(true);
    expect(canTransition(ASSET_TRANSITIONS, "fetching", "normalizing")).toBe(true);
    expect(canTransition(ASSET_TRANSITIONS, "normalizing", "ready")).toBe(true);
    expect(canTransition(ASSET_TRANSITIONS, "ready", "failed")).toBe(false);
    expect(canTransition(ASSET_TRANSITIONS, "failed", "fetching")).toBe(true);
  });

  test("build lifecycle", () => {
    expect(canTransition(BUILD_TRANSITIONS, "draft", "queued")).toBe(true);
    expect(canTransition(BUILD_TRANSITIONS, "generating", "ready")).toBe(true);
    expect(canTransition(BUILD_TRANSITIONS, "ready", "generating")).toBe(false);
    expect(canTransition(BUILD_TRANSITIONS, "failed", "queued")).toBe(true);
  });

  test("slide lifecycle", () => {
    expect(canTransition(SLIDE_TRANSITIONS, "pending", "authored")).toBe(true);
    expect(canTransition(SLIDE_TRANSITIONS, "authored", "validated")).toBe(true);
    expect(canTransition(SLIDE_TRANSITIONS, "validated", "ready")).toBe(true);
    expect(canTransition(SLIDE_TRANSITIONS, "authored", "rejected")).toBe(true);
    expect(canTransition(SLIDE_TRANSITIONS, "rejected", "pending")).toBe(false);
  });

  test("terminal states have no exits", () => {
    expect(isTerminal(ASSET_TRANSITIONS, "ready")).toBe(true);
    expect(isTerminal(BUILD_TRANSITIONS, "ready")).toBe(true);
    expect(isTerminal(SLIDE_TRANSITIONS, "ready")).toBe(true);
  });

  test("session modes map to build modes", () => {
    expect(SESSION_BUILD.finish).toBe("cover");
    expect(SESSION_BUILD.skim).toBe("extract");
    expect(SESSION_BUILD.review).toBeNull();
  });
});
