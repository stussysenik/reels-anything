# Reels Anything

Turn any finite source into a vertical feed of anchored slides.

A feed is an immutable cut over selected source ranges. Sessions are one mode × one scope: **Finish** covers a range, **Skim** extracts under a visible budget, **Review** returns what is due. Every slide resolves back to the exact page, timestamp, or DOM range it came from.

## Status

Monorepo scaffold and executable build docs. The v0 prototype is implemented in the next session from `opendocs/`; `packages/core` is already real and tested.

## Repository

```
apps/            Expo app + Hono API (v0: see opendocs/07-tasks.md)
packages/core/   Domain format: source parser, feed spec, ranges, state machines
docs/            Idea interview — how this converged
opendocs/        Executable specs and task ledger for v0
```

## Stack

- Expo (React Native + web) — one shell, iOS/Android/web
- Hono — typed API, edge-ready
- Turso / libSQL + Drizzle — local file in dev, remote in production
- Bun workspaces — installs, tests, scripts
- MIT — the format and shell are open source

## Run

```bash
bun install
bun run check        # typecheck + core tests
```

App and API commands land with T1 and T7 in `opendocs/07-tasks.md`.

## Docs

- `opendocs/README.md` — how the build executes
- `opendocs/07-tasks.md` — the ordered task ledger
- `docs/idea-interview.md` — inception and decisions

Reference implementation: [mit-ocw-reels](https://github.com/stussysenik/mit-ocw-reels) (SwiftUI). Its source classifier and feed behaviour are ported; its colour system is not.

## License

MIT. No content is shipped — sources and keys are yours.
