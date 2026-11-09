export const ASSET_KINDS = ["video", "audio", "document", "image", "web", "note"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_STATUSES = ["discovered", "fetching", "normalizing", "ready", "failed"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_TRANSITIONS = {
  discovered: ["fetching"],
  fetching: ["normalizing", "failed"],
  normalizing: ["ready", "failed"],
  ready: [],
  failed: ["fetching"],
} as const satisfies Record<AssetStatus, readonly AssetStatus[]>;

export const BUILD_STATUSES = ["draft", "queued", "generating", "ready", "failed"] as const;
export type BuildStatus = (typeof BUILD_STATUSES)[number];

export const BUILD_TRANSITIONS = {
  draft: ["queued"],
  queued: ["generating", "failed"],
  generating: ["ready", "failed"],
  ready: [],
  failed: ["queued"],
} as const satisfies Record<BuildStatus, readonly BuildStatus[]>;

export const SLIDE_STATUSES = ["pending", "authored", "validated", "ready", "rejected"] as const;
export type SlideStatus = (typeof SLIDE_STATUSES)[number];

export const SLIDE_TRANSITIONS = {
  pending: ["authored"],
  authored: ["validated", "rejected"],
  validated: ["ready", "rejected"],
  ready: [],
  rejected: [],
} as const satisfies Record<SlideStatus, readonly SlideStatus[]>;

export const FEED_MODES = ["cover", "extract"] as const;
export type FeedMode = (typeof FEED_MODES)[number];

export const SESSION_MODES = ["finish", "skim", "review"] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

export const SESSION_BUILD: Record<SessionMode, FeedMode | null> = {
  finish: "cover",
  skim: "extract",
  review: null,
};

export const SLIDE_STATES = ["unseen", "covered", "skipped"] as const;
export type SlideState = (typeof SLIDE_STATES)[number];

export const MEMORY_STATES = ["new", "learning", "due", "retained"] as const;
export type MemoryState = (typeof MEMORY_STATES)[number];

export function canTransition<T extends string>(
  table: Record<T, readonly T[]>,
  from: T,
  to: T,
): boolean {
  return table[from].includes(to);
}

export function isTerminal<T extends string>(table: Record<T, readonly T[]>, state: T): boolean {
  return table[state].length === 0;
}
