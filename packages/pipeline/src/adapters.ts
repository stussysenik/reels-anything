import type { AssetKind, ParseAnchor } from "@reels/core";

export type AssetRow = {
  id: string;
  kind: AssetKind;
  uri: string;
  label?: string | null;
  mime: string | null;
  durationMs: number | null;
};

export type NormalizedAsset = {
  text: string;
  anchors: ParseAnchor[];
  durationMs: number | null;
  pageCount: number | null;
  contentKey: string;
  extractor: string;
  extractorVersion: string;
};

export type Normalizer = (asset: AssetRow, signal: AbortSignal) => Promise<NormalizedAsset>;

export type Transcriber = (
  bytes: Uint8Array,
  mime: string,
) => Promise<{ text: string; anchors: ParseAnchor[] }>;

export type Storage = {
  put(id: string, bytes: Uint8Array, mime: string): Promise<string>;
  open(uri: string, start?: number, end?: number): Promise<ReadableStream>;
  stat(uri: string): Promise<{ size: number; mime: string }>;
};

export async function readStream(stream: ReadableStream): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}
