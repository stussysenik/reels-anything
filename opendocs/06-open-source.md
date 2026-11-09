# 06 — Open source

License: MIT (`../LICENSE`). The format (`@reels/core`), the shell (Expo app), and the API are open source.

## What ships

- Code, schema, migrations, adapters, fixtures.
- A self-host path that needs no third-party account: local libSQL file, local media directory, mock adapters.

## What never ships

- Source content, transcripts, media, or user data.
- API keys, tokens, `.env` files.
- The private `mit-ocw-reels` repository or its assets.

## Self-host (v0)

```bash
bun install
cp .env.example .env
bun run db:migrate
bun run dev:api        # http://localhost:3001
bun run dev:app        # Expo
```

- Database: `file:.data/local.db` by default. Turso remote is `TURSO_DATABASE_URL=libsql://…` + token.
- Media: `STORAGE_DIR`. S3/R2 is a storage adapter, not a schema change.
- AI: no key means mock normalizers and the mock author. Real path is OpenAI-compatible; any provider that speaks the same API works.
- Single user: no auth in v0. `feeds.owner_id` defaults to `local`; multi-tenant auth is a reviewed migration.

## Security

- SSRF guard on every URL: http/https only, DNS resolved, private/loopback/link-local/multicast rejected, max 3 redirects re-checked per hop.
- HTML 10 MB, upload 25 MB, MIME sniffed.
- No source HTML rendered in the app; only extracted text and media.
- Rate limits on mutating routes; no wildcard CORS in production.
- Secrets only from env. The app never receives provider keys.

## Rights

- The code is MIT. The sources are not.
- A feed is a private, personal index over material the user can access. v0 has no sharing or publishing of builds.
- Slides carry source `uri`, title, and anchors for attribution and inspection.
- Users are responsible for the terms of the sources they add. Open-sourcing the generator does not license the content it processes.
- If sharing ships, it shares the recipe (spec) and metadata — not extracted text or media unless the source license allows it.

## Contribution

- Pure logic lives in `@reels/core` and needs tests; no I/O there.
- One schema change per task: migration + Drizzle schema + core validator + task checkbox.
- New media kind = new normalizer + adapter test, same contract.
- Commits: `type(scope): three words`, no body. One intention per commit.
