# 05 — Pipeline

`@reels/pipeline` turns a normalized asset and a feed spec into an immutable build. It is the only producer of slides.

## Stages

```
asset bytes ──► normalize ──► text + anchors + contentKey
                                     │
spec (ranges, mode, budget) ──► segment ──► units
                                     │
                                author ──► headline/body/quote
                                     │
                               validate ──► cover partition | extract budget
                                     │
                                assemble ──► slides, ordinal, status=ready
```

## Adapter interfaces

```ts
export type NormalizedAsset = {
  text: string;
  anchors: ParseAnchor[];
  durationMs: number | null;
  pageCount: number | null;
  contentKey: string;          // "sha256:" + hash(snapshot text)
  extractor: string;
  extractorVersion: string;
};

export type Normalizer = (asset: AssetRow, signal: AbortSignal) => Promise<NormalizedAsset>;

export type Unit = {
  assetId: string;
  start: number;
  end: number;
  unit: "time" | "page";
  text: string;
};

export type AuthoredSlide = {
  headline: string;
  body: string;
  quote: string | null;
};

export type Author = (units: Unit[], mode: FeedMode) => Promise<AuthoredSlide[]>;
```

Two more seams, both defined in `packages/pipeline/src/adapters.ts`:

```ts
export type Transcriber = (bytes: Uint8Array, mime: string) => Promise<{ text: string; anchors: ParseAnchor[] }>;
export type Storage = {
  put(id: string, bytes: Uint8Array, mime: string): Promise<string>;
  open(uri: string, start?: number, end?: number): Promise<ReadableStream>;
  stat(uri: string): Promise<{ size: number; mime: string }>;
};
```

## v0 normalizers

| Kind | Library / route | Anchors |
|---|---|---|
| web | `fetch` (SSRF guard) → `linkedom` + `@mozilla/readability` | `{ line }` per paragraph; `{ dom }` selector |
| note | direct | `{ line }` per paragraph |
| pdf | `unpdf` per page | `{ page }` |
| video/audio upload | ASR adapter; duration from metadata | `{ t0, t1 }` per segment |
| youtube video | `youtube-transcript` captions; no audio download in v0 | `{ t0, t1 }` per caption line |

Rules:

- HTML cap 10 MB, upload cap 25 MB. MIME sniffed; mismatch fails with `normalize_failed`.
- PDF page images are deferred: v0 shows extracted page text and the page value. The anchor (`page`) is still exact.
- A YouTube video without captions fails with `normalize_failed`; wiring ASR for YouTube is a v1 task.
- `contentKey` hashes the normalized text, not the bytes: extractor upgrades change it and therefore the spec.
- The original asset row and file are never rewritten. A re-normalization is a new asset version; v0 replaces `asset_texts` and bumps `contentKey`, then old builds remain playable from their stored text.

## Segmentation (deterministic)

Cover:

- Target 30 s per slide; min 15 s, max 60 s. Boundaries snap to the nearest anchor end within ±20% of target.
- The first slide starts at `range.start`; the last ends at `range.end`. No gaps.
- Documents: one page per slide; empty pages inherit the previous page's text, with the page anchor preserved.

Extract:

- The budget is source time selected, not wall-clock reading time. It is shown as `18 of 47 min`.
- Selection rule: include the first and last anchor of every range; then take evenly stratified anchor spans across the range until the budget is spent, snapped to sentence ends. Headings or chapter starts score first when the extractor records them.
- No model chooses what to omit. The result is reproducible and the response carries `selectedMs / totalMs`.

## Authoring

- Mock author (default, no key): headline = first 8 words; body = first two sentences; quote = the first sentence. Deterministic, always valid.
- LLM author (when `OPENAI_API_KEY` is set): one structured JSON call per build, max 40 units per call, batches of 40. Returns `[{ headline, body, quote }]` per unit.
- Contract: headline ≤ 80 chars, body ≤ 280 chars, quote must be an exact substring of the unit text after whitespace normalisation.
- One retry on contract failure. After that, the build falls back to the mock author for the failing units; a build never fails on prose quality.
- `generator = "v0"` covers segmentation + prompt + validator versions. Any change bumps it, producing a new spec hash and a new build.

## Validation

Run in this order; a failure fails the build with the first code:

1. `feedSpecSchema` — mode, budget, non-empty sources and ranges.
2. `validateRangeSet` — bounds, empty, overlap.
3. `validateCoverPartition` or `validateExtract` — the core invariants.
4. Quote containment and headline/body limits.
5. Slide anchors inside their interval; interval inside its range.

Draft previously validated builds are never mutated; a fix is a new build.

## Failure codes

| Code | Meaning | Recovery |
|---|---|---|
| `no_text` | extractor produced nothing | new source version |
| `no_transcript` | media has no captions and ASR is off | add key or upload with ASR |
| `ssrf_blocked` | URL resolves to a private range | rejected |
| `too_large` | over caps | rejected |
| `invalid_partition` | validator failed after assembly | bug; build fails |
| `author_contract` | model output invalid twice and fallback failed | retry build |

## Cost and latency (v0)

- Mock adapters by default: a build is milliseconds and free.
- LLM path: at most one call per 40 slides. A 47-minute lecture at 30 s/slide is ~94 slides → 3 calls.
- Transcription is the expensive path: process one asset at a time, cache by content hash, never re-transcribe on recompute.
- Builds run inline with a 120 s cap; a timeout marks `failed` and the retry reuses normalized text.

## Deferred

Narration/TTS, video export, image generation, chapter detection beyond headings, embeddings, cross-source ordering beyond `ordinal`, and FSRS scheduling. Each is an adapter or a new build mode, not a schema rewrite.
