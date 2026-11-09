# 02 — Data model

SQLite via libSQL. All ids are ULIDs (26 chars, sortable). All timestamps are epoch milliseconds (integer). All ranges are integers in the asset's native unit: milliseconds for time, zero-based pages for documents. Range end is exclusive.

## Drizzle schema

`packages/db/src/schema.ts`:

```ts
import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from "drizzle-orm/sqlite-core";
import type { ParseAnchor, Range } from "@reels/core";

const now = () => Date.now();

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  kind: text("kind", { enum: ["video", "audio", "document", "image", "web", "note"] }).notNull(),
  uri: text("uri").notNull(),
  mime: text("mime"),
  contentHash: text("content_hash"),
  durationMs: integer("duration_ms"),
  pageCount: integer("page_count"),
  status: text("status", { enum: ["discovered", "fetching", "normalizing", "ready", "failed"] })
    .notNull().default("discovered"),
  error: text("error"),
  createdAt: integer("created_at").notNull().$defaultFn(now),
  readyAt: integer("ready_at"),
}, (table) => [
  index("assets_status_idx").on(table.status),
  index("assets_hash_idx").on(table.contentHash),
]);

export const assetTexts = sqliteTable("asset_texts", {
  assetId: text("asset_id").primaryKey().references(() => assets.id),
  contentKey: text("content_key").notNull(),
  text: text("text").notNull(),
  lang: text("lang"),
  anchors: text("anchors", { mode: "json" }).$type<ParseAnchor[]>().notNull(),
  extractor: text("extractor").notNull(),
  extractorVersion: text("extractor_version").notNull(),
  createdAt: integer("created_at").notNull().$defaultFn(now),
});

export const feeds = sqliteTable("feeds", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("local"),
  name: text("name").notNull(),
  defaultMode: text("default_mode", { enum: ["cover", "extract"] }).notNull(),
  createdAt: integer("created_at").notNull().$defaultFn(now),
  archivedAt: integer("archived_at"),
}, (table) => [index("feeds_owner_idx").on(table.ownerId)]);

export const feedSources = sqliteTable("feed_sources", {
  feedId: text("feed_id").notNull().references(() => feeds.id),
  assetId: text("asset_id").notNull().references(() => assets.id),
  ordinal: integer("ordinal").notNull(),
  ranges: text("ranges", { mode: "json" }).$type<Range[]>().notNull(),
}, (table) => [
  primaryKey({ columns: [table.feedId, table.ordinal] }),
  index("feed_sources_asset_idx").on(table.assetId),
]);

export const builds = sqliteTable("builds", {
  id: text("id").primaryKey(),
  feedId: text("feed_id").notNull().references(() => feeds.id),
  mode: text("mode", { enum: ["cover", "extract"] }).notNull(),
  budgetMs: integer("budget_ms"),
  specHash: text("spec_hash").notNull(),
  generator: text("generator").notNull(),
  status: text("status", { enum: ["draft", "queued", "generating", "ready", "failed"] })
    .notNull().default("draft"),
  error: text("error"),
  slideCount: integer("slide_count").notNull().default(0),
  createdAt: integer("created_at").notNull().$defaultFn(now),
  readyAt: integer("ready_at"),
}, (table) => [
  uniqueIndex("builds_feed_spec_idx").on(table.feedId, table.specHash),
  index("builds_status_idx").on(table.status),
]);

export const slides = sqliteTable("slides", {
  id: text("id").primaryKey(),
  buildId: text("build_id").notNull().references(() => builds.id),
  ordinal: integer("ordinal").notNull(),
  assetId: text("asset_id").notNull().references(() => assets.id),
  start: integer("start").notNull(),
  end: integer("end").notNull(),
  unit: text("unit", { enum: ["time", "page"] }).notNull(),
  headline: text("headline").notNull(),
  body: text("body"),
  quote: text("quote"),
  anchors: text("anchors", { mode: "json" }).$type<ParseAnchor[]>().notNull(),
  status: text("status", { enum: ["pending", "authored", "validated", "ready", "rejected"] })
    .notNull().default("pending"),
}, (table) => [uniqueIndex("slides_build_ordinal_idx").on(table.buildId, table.ordinal)]);

export const progress = sqliteTable("progress", {
  buildId: text("build_id").notNull().references(() => builds.id),
  slideId: text("slide_id").notNull().references(() => slides.id),
  state: text("state", { enum: ["unseen", "covered", "skipped"] }).notNull().default("unseen"),
  positionMs: integer("position_ms"),
  updatedAt: integer("updated_at").notNull().$defaultFn(now),
}, (table) => [primaryKey({ columns: [table.buildId, table.slideId] })]);

export const memory = sqliteTable("memory", {
  feedId: text("feed_id").notNull().references(() => feeds.id),
  assetId: text("asset_id").notNull().references(() => assets.id),
  start: integer("start").notNull(),
  end: integer("end").notNull(),
  unit: text("unit", { enum: ["time", "page"] }).notNull(),
  step: integer("step").notNull().default(0),
  dueAt: integer("due_at"),
  reps: integer("reps").notNull().default(0),
  updatedAt: integer("updated_at").notNull().$defaultFn(now),
}, (table) => [primaryKey({ columns: [table.feedId, table.assetId, table.start, table.end] })]);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<unknown>().notNull(),
});
```

## FeedSpec

Built by the API from `feeds` + `feed_sources` + `asset_texts.contentKey`. Validated by `feedSpecSchema` in `@reels/core`.

```json
{
  "version": 1,
  "mode": "cover",
  "generator": "v0",
  "budgetMs": null,
  "sources": [
    {
      "assetId": "01J...",
      "contentKey": "sha256:...",
      "ranges": [{ "start": 0, "end": 2820000, "unit": "time" }]
    }
  ]
}
```

Rules:

- `cover` requires `budgetMs: null`; `extract` requires a positive `budgetMs`.
- One source entry per asset; ranges within an asset do not overlap.
- `specHash = sha256(stableStringify(spec))`. Key order never changes the hash.
- `(feedId, specHash)` is unique. Re-requesting the same build returns the existing row.
- `contentKey` is `sha256:` + hash of the snapshot text. A re-normalized asset changes the key and therefore the spec.

## State machines (`@reels/core`)

| Machine | States | Notes |
|---|---|---|
| Asset | discovered → fetching → normalizing → ready / failed | failed retries at fetching |
| Build | draft → queued → generating → ready / failed | failed retries at queued |
| Slide | pending → authored → validated → ready / rejected | rejected is terminal |
| Session | finish · skim · review | selects build; never mutates |
| Progress | unseen → covered / skipped | derived from playback events |
| Memory | new → learning → due → retained | fixed ladder; v0 T10 |

Transition tables live in `packages/core/src/states.ts`; `canTransition` is the only guard.

## Invariants (must be enforced twice: API + validator)

- Cover: slide intervals partition each selected range exactly.
- Extract: every slide inside a range; no overlaps; total time ≤ budget; pages unsupported v0.
- Every slide interval is contained in its source range; every anchor points inside that interval.
- A skipped slide never counts as covered.
- Ready builds and their slides never update. Progress and memory may update.

## Memory ladder (v0)

`MEMORY_INTERVALS_MS = [1, 3, 7, 21, 60] days`.

- `covered` → `step = 1`, `dueAt = now + 1d`.
- Watching a due slide again → `step += 1`, `reps += 1`; past 60d the state is `retained`.
- Skipping a due slide leaves the step unchanged and moves `dueAt` forward by one day.
- Review orders due slides first by `dueAt`, then the feed resumes.

## Migration path

- Multi-tenant: `owner_id` already exists on feeds; add auth, scope every read/write by owner, and migrate progress/memory keys.
- FSRS: replace the ladder with per-slide stability/difficulty. The `memory` table gains columns; the ladder columns become derived.
- S3/R2: storage adapter only, no schema change.
