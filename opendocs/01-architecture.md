# 01 — Architecture

## Shape

```
Expo app (iOS · Android · web)
        │  TanStack Query, typed fetch
        ▼
Hono API (Bun)
        │  spec → build → slides
        ├──────────────► @reels/pipeline (normalize · segment · author · validate)
        ├──────────────► @reels/db (Drizzle + libSQL)  → Turso local file / remote
        ├──────────────► @reels/core (pure format: spec, ranges, machines)
        └──────────────► Storage adapter (local dir v0; S3/R2 seam)
```

The app never talks to the database. The API is the only writer. The pipeline is the only producer of slides. `@reels/core` is imported by all three and has no I/O.

## Monorepo

```
apps/
  app/                 Expo Router shell
  api/                 Hono server + inline jobs
packages/
  core/                domain format (exists)
  db/                  Drizzle schema, client, migrations
  pipeline/            normalizers, segmenter, author, validator, adapters
  ui/                  tokens + shared primitives
```

## Data flow

1. **Intake** — `POST /assets` with a URL or note, or `POST /assets/upload` for a file. `parseSource` classifies the reference. Asset row enters `discovered`.
2. **Normalize** — fetch or read the asset, extract a text layer plus anchors, hash the content, snapshot it. Asset enters `ready` with a `contentKey`.
3. **Feed** — `POST /feeds` stores sources and ranges. The default mode is frozen.
4. **Build** — `POST /feeds/:id/builds` validates the ranges, assembles the `FeedSpec`, hashes it, and returns the existing build for the same hash or starts one.
5. **Generate** — segment ranges, author slides inside fixed units, validate anchors and invariants, assemble. Build enters `ready`.
6. **Session** — the app asks for a session (`mode`, scope), receives ordered slides, writes progress.
7. **Review** — due slides from the memory ladder are ordered first inside Review scope.

## Determinism boundaries

Deterministic:

- Range validation, cover partitioning, extract containment, spec hashing, slide placement.
- The slide structure given a spec and a generator version.
- IDs are ULIDs; order is stored explicitly, never inferred from time.

Versioned, not deterministic:

- Authored prose. It is cached inside an immutable build and never regenerated in place.
- Any upstream change (URL content, model, prompt, extractor) produces a new `contentKey` or `generator`, therefore a new spec hash and a new build.

Consequence: a build reproduces from its snapshot, not from a live URL. If the snapshot is gone, the build still plays its stored anchors and text; re-normalization is a new asset version and a new build.

## Job model

v0 runs jobs inline in the API process: create the row, kick a promise, return the row, let the app poll. The seam for a worker is one interface:

```ts
export type JobRunner = (buildId: string, spec: FeedSpec) => Promise<void>;
```

Swap the inline runner for a queue without touching routes, schema, or app. One build at a time per process; concurrency 2 across builds.

## Storage

- URL assets stream from the origin. No proxy in v0; the player seeks the origin directly.
- Uploads live under `STORAGE_DIR` and are served by the API with HTTP range support.
- `StorageAdapter` is the only writer: `put(id, bytes) → uri`, `open(uri, start, end) → stream`, `stat(uri)`. S3/R2 is a new adapter, not a schema change.

## Reference implementation

`mit-ocw-reels` (SwiftUI, MIT-adjacent educational project) supplies proven patterns:

- `SourceParser` — pure, total classifier. Ported to `packages/core/src/sources/parse.ts` with its test table.
- Fixed-timestep paging physics and the player pool — behaviour to match in the Expo pager; do not port the Swift.
- Feed preferences (thumbs up/down weighting) — deferred; v0 sessions are deterministic, not ranked.

Not carried over: the OKLCH school palette, gradient cards, WKWebView player pool. The current design direction is monochrome and hairline-based.

## Open-source boundary

Code and format: MIT. Content: never bundled. Keys: bring your own. Fixtures: public domain only. See `06-open-source.md`.
