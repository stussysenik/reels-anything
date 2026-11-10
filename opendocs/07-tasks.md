# 07 — Task ledger

Ordered. One task at a time. Check a box only when its **done-when** passes. The ledger is the only progress record.

## T0 — Scaffold and domain format `[x]` (2026-11-09)

- Bun workspace, base tsconfig, gitignore, env example, MIT license, README.
- `@reels/core`: ids, anchors, states, ranges, feed spec, source parser.
- Evidence: `bun run check` → typecheck clean, 51 tests pass.
- Executable docs written in `opendocs/`.

## T1 — Database and API skeleton `[x]` (2026-11-09)

**Files:** `packages/db/{package.json,tsconfig.json,drizzle.config.ts,src/schema.ts,src/client.ts,src/migrate.ts}`, `apps/api/{package.json,tsconfig.json,src/index.ts,src/env.ts}`

**Steps**

1. Create `packages/db` with the schema from `02-data-model.md`. Dependencies: `drizzle-orm`, `@libsql/client`, `@reels/core`. Dev: `drizzle-kit`.
2. `client.ts`: `createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN || undefined })`; export `db = drizzle(client, { schema })`.
3. `migrate.ts`: `migrate(db, { migrationsFolder: "./migrations" })`, then close.
4. `drizzle.config.ts`: dialect sqlite, schema path, out `migrations`, url from env with `file:.data/local.db` default.
5. Create `apps/api` with Hono, `GET /health`, env loader, error middleware. Dependencies: `hono`, `@reels/db`, `@reels/core`, `zod`.
6. Root scripts: `db:generate`, `db:migrate`, `dev:api`.

**Done when**

- `bun run db:generate` writes SQL; `bun run db:migrate` creates `.data/local.db`.
- `bun run dev:api` + `curl localhost:3001/health` → `{"ok":true}`.
- `bun run check` still passes.

## T2 — Assets, SSRF, storage `[x]` (2026-11-09)

**Files:** `apps/api/src/routes/assets.ts`, `apps/api/src/ssrf.ts`, `apps/api/src/storage.ts`, `apps/api/src/jobs.ts`

**Steps**

1. Port the URL guard: http/https only; resolve host with `node:dns/promises`; reject private, loopback, link-local, multicast; follow ≤3 redirects, re-check each hop; 10 MB HTML cap.
2. `Storage` adapter: `put`, `open`, `stat` over `STORAGE_DIR`; stream uploads with HTTP Range support at `GET /media/:assetId`.
3. `POST /assets` — classify with `parseSource` (or accept `kind: "note"`), insert `discovered`, kick normalization stub.
4. `POST /assets/upload` — 25 MB cap, MIME sniff, store, insert.
5. `GET /assets`, `GET /assets/:id` with text and anchors.
6. Content hash helper: `"sha256:" + sha256(bytes or text)`.

**Done when**

- Note and web URL create assets; private IP returns `unsafe_url`.
- Uploaded audio streams and seeks with a `Range` request.
- Unknown ids return `not_found`.

## T3 — Normalizers v0 `[x]` (2026-11-09)

**Files:** `packages/pipeline/src/normalize/{web,note,pdf,youtube,media}.ts`, `packages/pipeline/src/adapters.ts`, `packages/pipeline/fixtures/*`

**Steps**

1. web: fetch → `linkedom` → `@mozilla/readability`; anchors per paragraph `{ line }`.
2. note: split paragraphs; anchors `{ line }`.
3. pdf: `unpdf` per page; `pageCount`; anchors `{ page }`.
4. youtube: `youtube-transcript`; anchors `{ t0, t1 }`. No captions → `no_transcript`.
5. media upload: `Transcriber` adapter. Mock reads `fixtures/lecture.ts`; OpenAI adapter (if key) uses `verbose_json` for segment timestamps.
6. Write `asset_texts` snapshot, set `contentKey`, asset `ready`.
7. Fixtures: an original public-domain lecture passage with timestamps and a short article.

**Done when**

- Fixture note, article URL, and PDF each normalize to text + anchors.
- Mock media upload normalizes with timestamps.
- Failure codes map to 422s; no key path never throws.

## T4 — Feeds, specs, builds `[x]` (2026-11-09)

**Files:** `apps/api/src/routes/feeds.ts`, `apps/api/src/routes/builds.ts`, `packages/pipeline/src/spec.ts`

**Steps**

1. `POST /feeds` — validate every range against `durationMs`/`pageCount` using `validateRangeSet`; insert feed + sources; freeze `defaultMode`.
2. `POST /feeds/:id/builds` — assemble `FeedSpec` from sources, content keys, mode, budget; `feedSpecSchema`; `specHash`.
3. Return the existing build when `(feedId, specHash)` exists. Otherwise insert `queued`, kick the job, return `201`.
4. `GET /feeds`, `GET /feeds/:id`, `PATCH`, `DELETE` (archive), `POST /feeds/:id/duplicate`.
5. `GET /builds/:id`, `GET /builds/:id/slides`, progress upsert.

**Done when**

- Invalid range → `422 range_invalid`.
- Two identical build POSTs → one row, second returns `200`.
- Duplicate feed copies ranges and does not touch the original.

## T5 — Generation and validation `[x]` (2026-11-09)

**Files:** `packages/pipeline/src/segment.ts`, `packages/pipeline/src/author.ts`, `packages/pipeline/src/validate.ts`, `apps/api/src/routes/builds.ts` (job)

**Steps**

1. Segments: cover partition (30 s target, anchor snapping) and extract stratification (first/last anchor, even spans, budget cap). Deterministic.
2. Mock author by default; LLM batch author behind `OPENAI_API_KEY`. Contract checks from `05-pipeline.md`; one retry; extractive fallback.
3. Validate with `validateCoverPartition` / `validateExtract`, quote containment, anchor containment.
4. Assemble slides with ordinal; set `slideCount`, build `ready`.
5. Failure marks `failed` with a code; retry transitions `failed → queued`.

**Done when**

- Fixture lecture builds a cover feed with no validator issues.
- Fixture article set builds an extract feed under budget; `selectedMs ≤ budgetMs`.
- Same spec returns the same build; retries do not create a second ready build.
- A 47-minute fixture with mock adapters completes in < 2 s.

## T6 — Expo shell `[x]` (2026-11-09)

**Files:** `apps/app/*`, `packages/ui/src/tokens.ts`

**Steps**

1. `bunx create-expo-app@latest apps/app` (default template, Expo Router). Remove starter content.
2. Add `expo-video`, `expo-audio`, `expo-image`, `@tanstack/react-query`.
3. `packages/ui`: tokens from `04-app.md`.
4. `app/_layout.tsx`: QueryClientProvider, stack, safe area; `app/(tabs)/_layout.tsx`: Feeds · Media text tabs, hairline.
5. `src/api.ts`: typed fetch wrappers; `EXPO_PUBLIC_API_URL`.
6. Root scripts: `dev:app`.
7. If Metro cannot resolve `@reels/core` from the workspace, set `watchFolders` and `nodeModulesPaths` in `apps/app/metro.config.js` per the Expo monorepo guide; do not duplicate the core package.

**Done when**

- App boots on the iOS simulator and web.
- Feeds tab shows the title and a single `Add feed` row; Media shows an empty structure with no explanatory prose.

## T7 — Feeds, Add, Media screens `[x]` (2026-11-09)

**Files:** `apps/app/app/(tabs)/index.tsx`, `apps/app/app/(tabs)/media.tsx`, `apps/app/app/add.tsx`, `apps/app/src/components/*`

**Steps**

1. Feeds list: name + date, hairline; `Generating` value while building; long-press Rename / Duplicate shorter / Delete.
2. Add: source panel (search, Add sources, Create note), range step (full range with editable start/end values), mode step (Finish / Skim budget 3·10·30·60), Build.
3. Media: assets once, status value, extent value.
4. Poll assets and builds; values update in place.

**Done when**

- A note feed can be created from the UI end to end and appears as `Generating` then a date.
- Duplicate shorter creates a second row after the first is ready.
- No screen contains explanatory sentences or future-state copy.

## T8 — Player, session, source `[x]` (2026-11-09)

**Files:** `apps/app/app/feed/[id].tsx`, `apps/app/app/session/[id].tsx`, `apps/app/app/source/[assetId].tsx`, `components/{FeedPlayer,SlideView,ModeSelector,SourceAction,SkipAction}.tsx`

**Steps**

1. Vertical `FlatList` pager; active index drives playback; one player warm per active + next.
2. Slide renderers per kind from `04-app.md`.
3. Video/audio seek to `start`, pause at `end`; write `covered`.
4. Mode selector: Finish · Skim · Review with active underline; values `Covered x/y`, `Due n`.
5. Source action opens the asset at the slide anchor; Skip writes `skipped`.

**Done when**

- A cover session plays slide 1 to the range end, pauses, and `covered` increments.
- Source opens the video at the exact `t0`; PDF shows the exact page.
- Review is disabled at `Due 0` and shows only a value, no sentence.

## T9 — Memory and Review `[x]` (2026-11-09)

- Evidence: `bun run check` → 64 tests pass; live review returns due first; builds unchanged.

**Files:** `packages/core/src/memory.ts`, `apps/api/src/routes/session.ts`

**Steps**

1. Ladder `[1, 3, 7, 21, 60]` days; pure `advance(step, event)` returning `{ step, dueAt, state }` with tests.
2. On `covered`, upsert memory keyed by `(feedId, assetId, start, end)`.
3. `GET /session?mode=review` orders due first by `dueAt`, then resume.
4. Session values: `covered`, `total`, `due`.
5. Skipped due slide defers one day; step unchanged.

**Done when**

- Covering a slide creates `dueAt` one day out.
- Review returns due slides first and never mutates builds.
- Unit tests cover each ladder transition and the retained terminal.

## T10 — End-to-end and self-host polish `[ ]`

**Files:** `scripts/smoke.ts`, `README.md`, `.env.example`, `opendocs/` final pass

**Steps**

1. `scripts/smoke.ts`: start API in-process or hit a running one; create note asset → feed → cover build → assert slides via `validateCoverPartition`; create article asset → extract build → assert budget; assert idempotent build.
2. README: run commands, self-host, screenshots section left for the owner's visual review.
3. Verify no secret, content, or fixture license issue.
4. Mark every task; run all gates.

**Done when**

- All six gates in `opendocs/README.md` pass.
- `bun run check` passes.
- One real lecture URL and one article set complete the full loop.
