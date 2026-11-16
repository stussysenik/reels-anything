import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from "drizzle-orm/sqlite-core";
import type { ParseAnchor, Range } from "@reels/core";

const now = () => Date.now();

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  kind: text("kind", { enum: ["video", "audio", "document", "image", "web", "note"] }).notNull(),
  label: text("label"),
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
