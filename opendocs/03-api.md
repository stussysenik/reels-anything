# 03 — API

Hono on Bun. All routes return JSON. Errors are `{ "error": { "code": string, "message": string } }` with the right status. No HTML is ever rendered from source content.

```ts
// apps/api/src/index.ts
import { Hono } from "hono";
import { cors } from "hono/cors";
import { assets } from "./routes/assets";
import { feeds } from "./routes/feeds";
import { builds } from "./routes/builds";
import { session } from "./routes/session";

const app = new Hono();
app.use("*", cors({ origin: process.env.EXPO_PUBLIC_API_URL ?? "*" }));
app.get("/health", (c) => c.json({ ok: true }));
app.route("/assets", assets);
app.route("/feeds", feeds);
app.route("/builds", builds);
app.route("/session", session);

export default { port: Number(process.env.API_PORT ?? 3001), fetch: app.fetch };
```

## Routes

| Method + path | Body | Returns |
|---|---|---|
| `GET /health` | — | `{ ok: true }` |
| `POST /assets` | `{ uri, kind? }` | `202` asset row, normalization kicked |
| `POST /assets/upload` | multipart `file`, optional `kind` | `202` asset row |
| `GET /assets` | — | assets, newest first |
| `GET /assets/:id` | — | asset + text layer + anchors |
| `POST /feeds` | `{ name, defaultMode, sources: [{ assetId, ranges }] }` | `201` feed |
| `GET /feeds` | — | feeds with `slideCount`, `coveredCount`, `dueCount` |
| `GET /feeds/:id` | — | feed + sources + builds |
| `PATCH /feeds/:id` | `{ name }` | feed |
| `DELETE /feeds/:id` | — | `204` (archives) |
| `POST /feeds/:id/builds` | `{ mode?, budgetMs? }` | `201` new build or `200` existing by spec hash |
| `POST /feeds/:id/duplicate` | `{ ranges?, mode?, budgetMs? }` | `201` forked feed |
| `GET /builds/:id` | — | build row; poll while queued/generating |
| `GET /builds/:id/slides` | — | ordered slides with source info |
| `POST /builds/:id/progress` | `{ slideId, state, positionMs? }` | `200` progress row |
| `GET /session` | `?mode=finish\|skim\|review&feedId=` | ordered slides + values |
| `GET /media/:assetId` | `Range` header | bytes for uploads; `302` for remote URLs |

## Contracts

Asset:

```json
{
  "id": "01J...",
  "kind": "video",
  "uri": "https://youtube.com/watch?v=...",
  "status": "ready",
  "durationMs": 2820000,
  "pageCount": null,
  "contentKey": "sha256:...",
  "error": null
}
```

Build request → response:

```json
{ "mode": "extract", "budgetMs": 180000 }
```

```json
{
  "id": "01J...",
  "feedId": "01J...",
  "mode": "extract",
  "budgetMs": 180000,
  "specHash": "…64 hex…",
  "generator": "v0",
  "status": "queued",
  "slideCount": 0,
  "error": null
}
```

Slide:

```json
{
  "id": "01J...",
  "ordinal": 3,
  "assetId": "01J...",
  "start": 372000,
  "end": 408000,
  "unit": "time",
  "headline": "Period does not depend on mass",
  "body": "For small swings, the period depends on length and gravity.",
  "quote": "For small swings, the period does not depend on the mass.",
  "anchors": [{ "t0": 372000, "t1": 408000 }],
  "state": "unseen",
  "source": { "kind": "video", "uri": "https://…" }
}
```

Session response:

```json
{
  "mode": "review",
  "feedId": "01J...",
  "covered": 12,
  "total": 34,
  "due": 4,
  "slides": [ /* due first, then resume, then unseen */ ]
}
```

## Behaviour

- **Idempotent build** — `POST /feeds/:id/builds` computes the spec, hashes it, and returns the existing row when `(feedId, specHash)` exists. Never rebuilds a ready build.
- **Async normalization** — `POST /assets` returns `202`; the app polls `GET /assets/:id` every second while status is `discovered | fetching | normalizing`. Normalization failure sets `failed` with a code.
- **Inline jobs v0** — the build POST queues a row, kicks `runBuild` in-process, returns immediately. Poll `GET /builds/:id`.
- **Progress** — `covered` when a slide reaches its anchored end or a text slide is dwelled 3s; `skipped` only from the explicit Skip action. Progress writes are upserts.
- **Review ordering** — due slides by `dueAt`, then the first unseen slide after the last covered ordinal. Finish and Skim order by ordinal.
- **Range validation** — every range is checked against the asset's `durationMs` or `pageCount` before insert. `422` with the issue code from `@reels/core`.
- **Duplicate** — copies sources and ranges into a new feed with an optional new mode/budget. The original is untouched.

## Errors

| Code | Status | Cause |
|---|---|---|
| `source_unparseable` | 422 | `parseSource` failed |
| `range_invalid` | 422 | bounds, overlap, empty, unit |
| `spec_invalid` | 422 | zod schema or mode/budget mismatch |
| `asset_not_ready` | 409 | build before normalization finished |
| `build_in_progress` | 409 | duplicate POST while generating |
| `not_found` | 404 | unknown id |
| `normalize_failed` | 422 | no transcript, unreadable PDF, fetch failed |
| `author_failed` | 500 | model failed twice and fallback failed |
| `unsafe_url` | 422 | SSRF guard rejected the host |

## Security (v0)

- Only `http:` and `https:` URLs. Resolve DNS, reject loopback, link-local, private, and multicast ranges. Follow at most 3 redirects, re-checking each hop.
- Cap HTML at 10 MB and uploads at 25 MB. Sniff `Content-Type`; reject mismatch.
- No CORS wildcard in production. No source HTML is rendered in the app.
- Rate limit: 30 requests/minute per IP for mutating routes (in-memory v0).
