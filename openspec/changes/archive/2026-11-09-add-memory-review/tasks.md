## 1. Core ladder

- [x] 1.1 `packages/core/src/memory.ts`: `MEMORY_LADDER_DAYS`, `advance`, `initialMemory`; export from `@reels/core`
- [x] 1.2 `packages/core/test/memory.test.ts`: each transition, clamping, retained terminal, skip deferral

## 2. Memory writes

- [x] 2.1 `recordMemory` upserts by `(feedId, assetId, start, end)`; skip with no record is a no-op
- [x] 2.2 `POST /builds/:id/progress` calls `recordMemory` for `covered` and `skipped`
- [x] 2.3 `GET /feeds/:id` returns memory-wide `dueCount`

## 3. Review session

- [x] 3.1 `GET /session` validates mode/feed and builds a due-first order: due by `dueAt` asc, then resume tail after the last covered ordinal
- [x] 3.2 Review never mutates builds or slides
- [x] 3.3 Session `due` counts only due entries matched in the chosen build; no ready build returns `due: 0`

## 4. Client

- [x] 4.1 `api.getSession` typed as `SessionResponse`
- [x] 4.2 Feed detail passes `dueCount` and opens review only when `due > 0`
- [x] 4.3 Session screen loads `/session` in review mode and renders `Due n`

## 5. Verify

- [x] 5.1 `bun run check` (typecheck + all tests) passes
- [x] 5.2 Live check on local DB: a fresh covering writes `dueAt ≈ now + 1 day`; review returns due slides first; builds unchanged
