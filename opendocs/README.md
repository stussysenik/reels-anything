# Reels Anything — v0 build docs

Executable specifications for the v0 prototype, written 2026-11-09. The product record lives in `../docs/idea-interview.md`.

Executor: any coding agent. Every task in `07-tasks.md` is self-contained — files, steps, commands, done-when. The `fission-ai` run named by the owner is external to this repo; nothing here depends on a specific executor.

## Stack (decided)

| Layer | Choice | Why |
|---|---|---|
| Monorepo | Bun workspaces | Fastest install/test loop; zero config; Node 26 present |
| App | Expo + Expo Router | iOS, Android, web from one shell |
| API | Hono on Bun | Typed, tiny, edge-ready; runs the v0 jobs inline |
| DB | Turso / libSQL | Local file in dev, remote in production; SQL |
| ORM | Drizzle | Typed schema, SQL migrations, libSQL driver |
| Validation | zod in `@reels/core` | One schema for API, pipeline, and agents |
| Server state | TanStack Query | Cache, retries, polling build status |
| Media | expo-video / expo-audio / expo-image | Native range playback |
| License | MIT | Maximum adoption of the format and shell |

## Order

T0 → T10 in `07-tasks.md`. Database before API; API before app; one vertical slice before broad screens. Do not parallelise across the app/API boundary until T5 passes.

## Gates

Each task ends with its own done-when. The full build is done only when all of these pass:

1. `bun run check` — typecheck and core tests.
2. `curl localhost:3001/health` returns `{"ok":true}`.
3. Expo app boots on iOS simulator and web.
4. One real lecture URL builds a Cover feed; one article set builds an Extract feed.
5. A build is byte-identical when created twice with the same spec hash.
6. A slide resolves to the exact source range in the player.

## Rules

- `@reels/core` is pure: no I/O, no globals, no network. Every state machine and validator is tested.
- A schema change ships with a migration and a validator update in the same task.
- Builds never mutate. A new range, budget, or mode is a new spec and a new build.
- No content, keys, or user media in the repository. Fixtures are public domain.
- Every task updates its checkbox in `07-tasks.md` in the same commit.
