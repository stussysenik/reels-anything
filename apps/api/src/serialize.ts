import type { assetTexts, assets, builds, feedSources, feeds, progress, slides } from "@reels/db";

export type AssetRow = typeof assets.$inferSelect;
type AssetTextRow = typeof assetTexts.$inferSelect;
export type FeedRow = typeof feeds.$inferSelect;
export type FeedSourceRow = typeof feedSources.$inferSelect;
export type BuildRow = typeof builds.$inferSelect;
export type SlideRow = typeof slides.$inferSelect;
type ProgressRow = typeof progress.$inferSelect;

export function assetJson(row: AssetRow, text?: AssetTextRow | null) {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    uri: row.uri,
    mime: row.mime,
    status: row.status,
    durationMs: row.durationMs,
    pageCount: row.pageCount,
    contentKey: text?.contentKey ?? null,
    error: row.error,
    createdAt: row.createdAt,
    readyAt: row.readyAt,
  };
}

export function assetDetailJson(row: AssetRow, text?: AssetTextRow | null) {
  return {
    ...assetJson(row, text),
    text: text?.text ?? null,
    anchors: text?.anchors ?? [],
    extractor: text?.extractor ?? null,
    extractorVersion: text?.extractorVersion ?? null,
  };
}

export function feedJson(row: FeedRow) {
  return {
    id: row.id,
    name: row.name,
    defaultMode: row.defaultMode,
    createdAt: row.createdAt,
    archivedAt: row.archivedAt,
  };
}

export function feedSourceJson(row: FeedSourceRow, asset?: AssetRow) {
  return {
    assetId: row.assetId,
    ordinal: row.ordinal,
    ranges: row.ranges,
    ...(asset === undefined
      ? {}
      : {
          asset: {
            kind: asset.kind,
            label: asset.label,
            uri: asset.uri,
            status: asset.status,
            durationMs: asset.durationMs,
            pageCount: asset.pageCount,
          },
        }),
  };
}

export function buildJson(row: BuildRow) {
  return {
    id: row.id,
    feedId: row.feedId,
    mode: row.mode,
    budgetMs: row.budgetMs,
    specHash: row.specHash,
    generator: row.generator,
    status: row.status,
    slideCount: row.slideCount,
    error: row.error,
    createdAt: row.createdAt,
    readyAt: row.readyAt,
  };
}

export function slideJson(
  row: SlideRow,
  source: { kind: AssetRow["kind"]; uri: string; label?: string | null },
  state?: ProgressRow["state"],
) {
  return {
    id: row.id,
    ordinal: row.ordinal,
    assetId: row.assetId,
    start: row.start,
    end: row.end,
    unit: row.unit,
    headline: row.headline,
    body: row.body,
    quote: row.quote,
    anchors: row.anchors,
    state: state ?? "unseen",
    source,
  };
}
