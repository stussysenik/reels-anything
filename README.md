# Reels Anything

Turn any finite source into a vertical feed of anchored slides.

A feed is an immutable cut over selected source ranges. Sessions are one mode × one scope: **Finish** covers a range, **Skim** extracts under a visible budget, **Review** returns what is due. Every slide resolves back to the exact page, timestamp, or DOM range it came from.

## Status

v0 prototype: Expo app, Hono API, local libSQL, and the pipeline (normalizers, segmentation, authoring, validation, review ladder) run end to end. `bun run check` is green and `bun run demo` loads a testable library.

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
bun run check        # typecheck + tests
bun run db:migrate   # create .data/local.db
bun run dev:api      # http://0.0.0.0:3001, prints every LAN address
bun run dev:app      # Expo; press i, a, or w
```

## Demo content

`bun run demo` migrates and seeds a library of real, legally usable sources,
then builds one reel per scenario. Start `bun run dev:api` first — the seed uses
the same HTTP API as the app.

| Reel | Source | Mode |
|---|---|---|
| Linear algebra · Lec 1 | MIT OCW 18.06 on YouTube (CC BY-NC-SA) | Finish |
| Physics · 8.01x Intro | Walter Lewin on YouTube (CC BY-NC-SA) | Finish |
| Duck and Cover (1951) | US government film, Internet Archive (public domain) | Finish |
| The Art of War · Book I | LibriVox reading, Internet Archive (public domain) | Finish |
| Aesop's Fables (PDF) | Internet Archive scan (public domain) | Finish |
| Earth from Apollo 17 | NASA image (public domain) | Finish |
| Field notes | written in-repo, no network | Finish |
| Gutenberg · New ebooks | Project Gutenberg RSS (public domain) | Finish |
| NASA · Image of the Day | NASA RSS (public domain) | Finish |
| NASA · News brief | NASA breaking-news RSS (public domain) | Skim, 5 min |

Use **RSS feed** on the Add screen for any other feed. The seed is idempotent:
it reuses assets and reels that already exist and only adds what is missing.
It also covers three slides of the Gutenberg reel and marks them due, so Review
is testable immediately. No media is copied into the repository; streams stay on
their original hosts and need outbound network access.

## Testing checklist

- Feeds shows every seeded reel; open one and swipe up through it.
- Finish plays each slide's own range and the covered count advances.
- Skim shows fewer slides than Finish and stays inside its budget.
- Review on `Gutenberg · New ebooks` starts with the three due slides.
- Source opens the exact page or timestamp of the active slide.
- Add › RSS feed accepts `https://www.nasa.gov/rss/dyn/breaking_news.rss` and selects its items.
- Add › Upload media takes a phone photo, PDF, or voice memo and builds a reel.

## Run on a phone

The API binds to every interface (`API_HOST`) and prints its addresses on boot.

```bash
cp .env.example .env
# set EXPO_PUBLIC_API_URL to the LAN address the API printed,
# e.g. http://192.168.1.24:3001
bun run dev:app
```

Scan the QR code with Expo Go or a development build. Phone and computer must
share a network; uploads and playback use the same LAN address. If the network
isolates clients, run Expo with `bunx expo start --tunnel` and expose the API
the same way.

## Docs

- `opendocs/README.md` — how the build executes
- `opendocs/07-tasks.md` — the ordered task ledger
- `docs/idea-interview.md` — inception and decisions

Reference implementation: [mit-ocw-reels](https://github.com/stussysenik/mit-ocw-reels) (SwiftUI). Its source classifier and feed behaviour are ported; its colour system is not.

## License

MIT. No content is shipped — sources and keys are yours.
