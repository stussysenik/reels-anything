import type { assetTexts, assets } from "@reels/db";

type AssetRow = typeof assets.$inferSelect;
type AssetTextRow = typeof assetTexts.$inferSelect;

export function assetJson(row: AssetRow, text?: AssetTextRow | null) {
  return {
    id: row.id,
    kind: row.kind,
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
