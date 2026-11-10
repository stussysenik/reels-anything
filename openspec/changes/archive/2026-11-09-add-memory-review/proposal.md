## Why

Covering a slide is currently terminal: the app records progress but never schedules the material again. Review is a dead mode (`Due 0`, disabled). Spaced repetition makes a feed a study surface rather than a one-pass feed, and the `memory` table already exists but has no writer.

## What Changes

- Add a fixed spaced-repetition ladder `[1, 3, 7, 21, 60]` days with a pure `advance(step, event)` returning `{ step, dueAt, state }`.
- Write a memory record keyed by `(feedId, assetId, start, end)` when progress becomes `covered`; a repeat covering advances one rung; a skip defers one day and keeps the rung.
- Add `GET /session?mode=review&feedId=` that orders due slides first (`dueAt` ascending), then the uncovered resume tail, and never mutates builds.
- Expose `dueCount` on `GET /feeds/:id`; Review in the app opens the session with due slides and shows `Due n`.
- Cover the ladder with unit tests including the retained terminal.

## Capabilities

### New Capabilities
- `review-memory`: interval ladder, memory writes on covered/skipped, and due-first session ordering.

### Modified Capabilities

## Impact

- `packages/core/src/memory.ts` (new, exported from `@reels/core`)
- `apps/api/src/routes/session.ts` (new route), `apps/api/src/routes/builds.ts` (progress hook), `apps/api/src/routes/feeds.ts` (`dueCount`), `apps/api/src/index.ts` (mount)
- `apps/app/app/session/[id].tsx`, `apps/app/app/feed/[id].tsx`, `apps/app/src/api.ts` (review session client)
- Uses existing `memory`, `slides`, `progress` tables; no migration change.
