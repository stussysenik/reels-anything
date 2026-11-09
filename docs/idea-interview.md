# Reels Anything — idea interview

Started 2026-11-09. A running record of how this idea converges, question by question.

How this file works:
- **Interview log** is append-only. Every question, the answer verbatim (or close), and the decision that follows.
- **Living synthesis** is updated in place. It is the current best statement of the product; it derives from the log and never contradicts it.
- **Parking lot** holds threads named but not yet asked, so nothing is lost between questions.

## Inception

### The pitch, as first stated

> "Turn anything into a reels feed" — like the MIT OCW curriculum conversion. Universal "bring anything" intake in the NotebookLM sense, but every output lives in a feed format. You can have separate, concern-isolated feeds or mixed ones.

Stated constraints:
- Build for myself first; open-source eventually.
- NotebookLM-level universal source intake (web, files, video sites, books, Drive, textbooks, copied text).
- Whole frontend and backend thought through, but at product-design/prototyping level, not production.
- Reference product: MIT OCW reels, already built in Swift.

### Provenance

- Reference repo: https://github.com/stussysenik/mit-ocw-reels (private at time of writing — 404 to the interview; local README confirms it is a Swift app).
- Reference images (NotebookLM):
  1. Sources panel — "Add sources" / "Create note", search-the-web field, scope chips: Web, Fast Research.
  2. "Create Audio and Video Overviews from websites" — search field, Web / Fast Research chips, and source-type buttons: Upload files, Websites, Play Books, Drive, Textbooks, Copied text; drag-and-drop hint with supported types (pdf, images, docs, audio, and more).

The reference images tell us what universal intake looks like. The open question is what universal *output* looks like.

## Interview log

### Q1 — What is one reel? (asked 2026-11-09)

- **Asked:** Definition of the atom: what does the learner get in 30–60 seconds, and what does the system store to produce it?
- **Recommendation put to the user:** One idea per reel, generated from one source fragment into a narrated card sequence (hook card, 2–4 visual beats, captions), stored as a structured script the client renders. An exported MP4 is a later share feature, not the core pipeline.
- **Why:** Instant, cheap generation; playback lives in the Swift client; the feed becomes a list of scripts, not a video CDN; export can be added without changing the model.
- **Answer:** "First come from the GitHub directory idea that I gave you — that's the basic format; one content per vertical slide. I guess I'm talking about the UI concept here mostly." The atom is inherited from mit-ocw-reels: a full-screen vertical slide, one content unit per slide, vertical scroll between slides.
- **Decision:** The atom is defined at the UI level: **one slide = one content unit**. The media inside a slide (text, image, narration, video) is deferred to Q2. The storage-artifact fork (structured script vs rendered clip) is deferred to the pipeline question; it must not change the UI contract.

### Q2 — What does one slide carry, and does it move on its own? (asked 2026-11-09)

- **Asked:** Is a slide a narrated visual that plays for 15–30 seconds with captions and advances by swipe, or a silent card read at the learner's own pace?
- **Recommendation put to the user:** Narrated by default, captions on, duration follows the narration; swipe advances, no auto-chain. Silence becomes a per-feed setting.
- **Why:** Audio plus motion is what makes it a reel rather than a flashcard, and narration sets a pace the learner does not have to manage.
- **Answer:** "You gotta think about it from the system design or industrial systems engineering. What you're touching on is behavior when our foundation is literally non-existent. Talk about the media inside — that's more important to the idea."
- **Decision:** Superseded. Playback behavior is derived after the content model and the pipeline exist. The media-inside question becomes Q3.

### Q3 — What is the media vocabulary of a slide? (asked 2026-11-09)

- **Asked:** Is a slide a typed document with a fixed block vocabulary, or a free-form canvas? And where do visuals come from: extracted from the source, deterministically rendered, or model-generated?
- **Recommendation put to the user:** A slide spec with a fixed vocabulary — headline, body, math, code, diagram, source figure — plus a narration track and captions. Every visual carries provenance: extracted, rendered, or generated. Generated imagery is the fallback skin, never the primary medium; video clips and interactive embeds wait.
- **Why:** One renderer and one validator per block; trust is checkable against the source; rights stay visible per block; the spec becomes the open-source interchange format. A free-form canvas makes verification and portability impossible.
- **Answer:** Pushback on narrowing the vocabulary. "I can imagine it taking in videos, any web rich media, categorize and fill in the whole... the feed could be mixed with audios or any media we take in. Set theory: .pdf, .wav, documents, pictures — define the entire range of all rich media." The individual-feed format is already roughly done. The Add page must also create and search feeds, with NotebookLM-style organization.
- **Decision:** The media vocabulary is open, not a fixed v1 subset. Documents, images, audio, video, web pages, and user notes are all in scope, and a slide may carry any of them. The constraint moves from *which media* to *how heterogeneous media normalize into one pipeline*.

### Organization sketch (captured 2026-11-09, from wireframes)

- **Main Page** — the user's feeds, plus Add.
- **My Feeds** — a list of feeds, each with name and date.
- **Individual feed** — the vertical slide player. Format already roughly done in mit-ocw-reels.
- **Add Page** — NotebookLM-style sources panel: Add sources, Create note, web search field, scope chips (Web, Fast Research), source-type buttons (files, websites, books, Drive, textbooks, copied text, drag-and-drop).
- Feeds are created and searched from Add; organization follows the NotebookLM pattern of container → sources → generated output.

### Design direction (captured 2026-11-09)

Scandinavian concrete design, taken literally:
- Black and white; colour only when it marks state.
- Thin hairlines; no fills that repeat a line.
- No redundant elements and no redundant strings — the HTML metaphor: nothing in the markup that the structure already says.
- Every title states what the thing is, absolutely. No adjectives, no instructions, no explanation of the panel.
- Strip each surface to its most essential element. Essentials only.

This governs every screen: Main, My Feeds, Add, the feed itself.

### Q4 — What is the one substance every source becomes? (asked 2026-11-09)

- **Asked:** With documents, images, audio, video, and web all in scope, what canonical form does a source take after intake so one pipeline can generate slides from any of it?
- **Reframed (ELI19, same day):** When you drop anything into a feed, what does the app keep from it? The pick, in plain terms: three things — what it says, where in the original it says it (page or timestamp), and the original file itself.
- **Recommendation put to the user:** A text layer with anchors. Every source normalizes to extracted text (OCR, ASR, article text, or the document's own text) plus pointers back into the original — page and bounding box, timestamp range, DOM range — and the original asset is retained. Generation reads text and anchors; playback resolves anchors back to the media.
- **Why:** One normalizer contract per media type; a new type means a new normalizer, not a new pipeline. Mixed feeds fall out for free: a slide about a video moment and a slide about a PDF figure are the same operation. Anchors keep provenance, trust, and rights checkable.
- **Worked example (illustration, not the answer):** one MIT OCW lecture video, 47:12.
  - What it says: transcript with every line timed — "For small swings, the period does not depend on the mass" at 18:32.
  - Where: 18:32–18:51 in the video; the board region on screen.
  - Original: the video file, untouched.
  - Slide 1: that quote as the headline, captions from the transcript, Source replays 18:32–18:51. Slide 2 renders T = 2π√(L/g) from the same board moment.
  - A WAV or a PDF runs the same kit: transcript with time marks, text with page marks. One pipeline for all three.
- **Answer:** Implied acceptance of the three-piece kit — "we're always working with the full content, but sometimes you want it shorter, so we need a category or somehow setting; work with immutability."
- **Decision:** The source record is immutable and complete: text, anchors, and original are kept whole. Length is not an intake property; it is a setting on the derived output. Re-cuts never mutate the source.

### Q5 — Where does length live? (asked 2026-11-09)

- **Asked:** Is length frozen into a feed at creation, with a fork to change it, or a live setting inside the feed that regenerates in place?
- **Recommendation put to the user:** Frozen at creation. `Duplicate shorter` creates the new cut; sources stay shared and immutable. Playback stays predictable, the main page stays an index of cuts, and no feed hides a variable.
- **Why:** A feed whose output changes under the learner destroys the one guarantee playback needs; forking keeps the old cut and the new one side by side.
- **Answer:** "There's the entirety of content and you can then select range and such." Length is not a separate dial; the range over the immutable source is the length control.
- **Decision:** Q5 is answered by the range model. A feed is a cut over one or more selected ranges; `Duplicate shorter` means duplicate with a narrower range. No hidden summarization dial, no regeneration of an existing cut.

### Q6 — Inside a selected range, does a cut cover everything? (asked 2026-11-09)

- **Asked:** Does the feed cover the whole selected range, or may it summarize parts away inside it?
- **Recommendation put to the user:** Cover everything. Want shorter, select less — the range is the only length control, so nothing is silently dropped and the learner can trust the cut against the source.
- **Why:** One control instead of two; coverage is checkable against anchors; summarization inside a range would make the cut's scope unknowable.
- **Answer:** The determinism principle decides it: bounded system, bounded decisions. "Finite media, finite decision system, bounded, constrained."
- **Decision:** Coverage was the call. Slide intervals partition the selected ranges; shortening happens only by narrowing or dropping ranges. An in-range summarizer would be an unbounded decision inside a bounded spec.
- **Status (2026-11-09):** Contested by the grill review — coverage may contradict the product's compression value. Reopened as Q8.

### Q7 — Who chooses slide boundaries? (asked 2026-11-09)

- **Asked:** Does the system partition each selected range into slides deterministically, or does the model decide what matters and where the cuts fall?
- **Recommendation put to the user:** The system segments. Boundaries snap to anchors (sentence and utterance timestamps, page and heading structure), and the slide count is computed from the spec before generation; the model only writes inside a fixed unit and is validated against it.
- **Why:** Exact progress ("8 of 12"), parallel and resumable builds, agent-planable specs, and a cut whose scope is checkable. Model-chosen boundaries make the decision system unbounded, which breaks determinism.
- **Answer:** _(pending)_
- **Decision:** _(pending)_
- **Build decision (2026-11-09):** System-chosen boundaries carried into `opendocs/05-pipeline.md`; the model writes inside a fixed unit and the validator enforces it.

### Q8 — Should a cut cover its range or extract from it? (asked 2026-11-09)

- **Asked:** Does a cut partition its selected range, or extract from it under a visible budget?
- **Recommendation put to the user:** Extract. The range is the scope of considered material, not a completeness promise. The budget (target minutes or slides) is frozen in the spec; every slide maps to real anchors; omissions are visible. Coverage was the interviewer's call and is open to veto.
- **Why:** A reels feed is compression. Range-only shortening means "watch less", not "get the gist", which is the original MIT OCW use case. Extraction stays bounded because spans come from anchors and the budget is finite.
- **Answer:** Both are needed — "sometimes you want to learn about the topic and you need to eventually finish that lecture, so there should be a mode... sometimes full range is necessary for mastery." The mode depends on the source list being targeted; the app has a global default, then the range. Learning value, spaced-repetition in a way.
- **Decision:** Two frozen feed modes, chosen at creation with a global default: **Cover** partitions the range and guarantees the lecture can be finished (mastery); **Extract** trims the range to a visible budget (gist). The source set suggests the mode; the range is the scope in both. Q6 coverage survives as the Cover mode, Q8 extraction as the Extract mode.

### Q9 — After a slide is watched, does it come back? (asked 2026-11-09)

- **Asked:** Does completion end the feed, or does the feed resurface slides on a schedule — fixed intervals, implicit signals, or explicit ratings?
- **Recommendation put to the user:** Resurfacing lite. Covered slides return on a fixed interval ladder (1, 3, 7, 21, 60 days); due slides surface at the top of the session; the feed shows two values, `Covered` and `Due`; no rating UI in v1.
- **Why:** Mastery needs re-exposure, but rating ceremony fights the reels format. A fixed ladder is deterministic, bounded, and adds no surface. FSRS proper can replace the ladder once watch-through provides a usable signal.
- **Answer:** _(pending)_
- **Decision:** _(pending)_
- **Build decision (2026-11-09):** The fixed ladder is proposed in `opendocs/02-data-model.md` and built in T9; no rating UI in v0. FSRS stays a later swap.

## Surface proposals

### Main page (2026-11-09, confirmed)

- A simple stacked vertical list of feeds: name + date, hairlines, nothing else.
- `Add feed` is the last row, same height as a feed row; with zero feeds, it is the only row.
- Tap opens. Long-press offers Rename, Duplicate shorter, Delete.
- While generating, the date position reads `Generating` — a value, not a sentence.
- No search on main while the list is short; search belongs to Add.

### Media tab (2026-11-09, proposed)

- A top-level library of every source asset, stored once: URL-based when web, file when uploaded.
- A range is a pointer — asset, start, end — never a copy. Feeds hold source references plus ranges.
- The text layer is extracted once per asset and cached; generation reads only the selected ranges.
- Playback streams and seeks the original; only export re-encodes.

## Operating scenarios (2026-11-09, proposed)

Overarching decision system: every session = one **mode** × one **scope**. The mode selects a prebuilt variant or triggers its build; the session never mutates the feed.

- Modes: **Finish** (cover variant; complete the range), **Skim** (extract variant; budget visible), **Review** (due slides first, then resume).
- Scope: one feed, or all feeds for Review.
- The feed's default mode is frozen at creation; the session may switch lens among built variants. Review assumes Q9 is answered yes.

| Scenario | Operating question | Proposed answer |
|---|---|---|
| App opens, ten minutes free | Due first or resume? | Review due, then resume. |
| Sitting down to learn a lecture | Finish or Skim? | Finish; the session may switch lens, builds unchanged. |
| Lecture finished | Next source or back to the list? | Next source in the feed; list when the feed is done. |
| Slide already known | Does skip count as done? | Skipped is recorded, never covered; it stays pending. |
| Two feeds, one topic | Mix? | Review spans all feeds; Finish and Skim stay per feed. |

Pending: user answers.

## Finite state machines (2026-11-09)

Principle: the system is a finite decision system over finite media. Every state is explicit, typed, serializable; transitions are bounded; jobs are idempotent and cacheable by content hash. View-local transients (sheet open, search text) are not system state. System state survives relaunch.

| Machine | States | Bound / invariant | UX · DX · AX |
|---|---|---|---|
| Asset | discovered → fetching → normalizing → ready / failed | finite bytes, duration, pages; immutable; keyed by content hash | visible intake status; idempotent normalizers; assets addressable |
| Range | start → end → committed | `0 ≤ start < end ≤ asset length`; snapped to anchors | selection is visible; one type; machine-readable |
| Feed spec | draft → queued → generating → ready / failed | finite sources × finite ranges × mode (cover or extract) × budget × generator version → spec hash | exact progress; replayable builds; agent-emittable |
| Slide | pending → authored → validated → ready | partitions its range: no gaps, no overlaps | trust; per-slide validator; inspectable |
| Session (proposed) | select mode and scope → open variant → playing → ended | mode × scope; variant prebuilt; never mutates the feed | one selector for every operating situation; agent-planable |
| Playback | open → playing / paused → ended | position ≤ feed duration | exact resume; one reducer; deterministic replay |
| Progress | unstarted → partial → covered / complete | derived from playback, never written by hand | no manual state; single source; queryable |
| Memory (proposed) | new → learning → due → retained | fixed interval ladder; per slide; bounded by feed size | due slides surface without ceremony; deterministic schedule |

Invariants: media is VOD only, never live or unbounded; ready cuts never mutate — change means a new spec; the same spec and generator version produce the same slide structure.

## Grill review (2026-11-09)

### 🔥 The Challenge
- Coverage likely ships stenography: 47 minutes at 30 s/slide is about 94 slides. Reels are compression, not partition.
- Determinism versus URL media: a remote asset can change or disappear, so the same spec no longer rebuilds. Only a retained text-layer snapshot makes a build reproducible.
- The six machines are a map, not a build order: asset and feed-build are the real jobs; playback and progress are view reducers.
- "No redundant strings" must not erase captions, labels, or accessibility affordances.

### ⚠️ The Risks
- Manual range selection costs more than watching. The shorter control the user asked for is a budget.
- `Duplicate shorter` multiplies near-identical rows; the main list needs grouping or it becomes clutter.
- Anchor validation versus paraphrase: strict quote checks kill teaching, loose checks ship hallucinations. The contract must be per slide type.
- Rights: streaming is not a license; open-sourcing the generator is not shipping cuts.
- Per-slide model cost and latency require stage caching by spec hash.

### 💡 The Counter-Arguments
- Extractive cut: scope plus budget; spans drawn from anchors; omissions visible; structure still deterministic.
- Machine-proposed ranges from chapters and headings instead of manual scrubbing.
- Precise determinism: deterministic structure, versioned generation, cached snapshots — not reproducible prose.

### ✅ What Would Convince Me
- One lecture, one range, budgets of 3, 10, and 30 minutes; spec JSON; every slide anchored; omissions visible.
- A rebuild after the source URL disappears, still playing from the snapshot.
- Manual range-selection timing measured against a chapter proposal.

## Living synthesis

The product is a stacked list of feeds; each feed is a vertical cut of slides, one content unit each, format inherited from mit-ocw-reels. A feed references immutable sources, a selected range, and a frozen default mode: **Cover** partitions the range so the lecture can be finished (mastery); **Extract** trims it to a visible budget (gist). Every session is one mode × one scope — Finish, Skim, or Review — and the mode selects a prebuilt variant; the session never mutates the feed. Sources keep text, anchors, and the original asset; text is extracted once and snapshotted, because determinism depends on the snapshot, not on a live URL. The system is a finite decision system over finite media: one declarative feed spec (sources, ranges, mode, budget, generator version) is the input, and the cut is its versioned build; asset and feed-build are the real jobs, while playback, progress, the session selector, and the proposed memory ladder are bounded state. Intake accepts the full rich-media range, so the foundation is the normalization contract: source type → text layer + anchors + retained asset → one generation pipeline. The surface is Scandinavian concrete: black and white, thin hairlines, no redundant elements or strings, no lost accessibility labels. The interview runs foundation-first: normalization → media library and ranges → generation → feed model → behavior.

## Build decision (2026-11-09)

The interview switched to a build session when the owner called it. Execution is deferred to a new session through `opendocs/`.

- Monorepo: Bun workspaces.
- App: Expo + Expo Router — iOS, Android, web from one shell.
- API: Hono on Bun; jobs run inline in v0.
- DB: Turso / libSQL + Drizzle.
- License: MIT; bring your own keys; no content bundled.
- Reference: the private `mit-ocw-reels` repo was cloned and reviewed. `SourceParser` is ported to `packages/core` with its test table; paging and feed behaviour are documented as parity targets; the OKLCH colour system is dropped for the monochrome direction.

Artifacts:

- `packages/core` — ids, anchors, ranges, feed spec, source parser, state machines. `bun run check`: 51 tests, typecheck clean.
- `opendocs/00–07` — product, architecture, data model, API, app, pipeline, open source, task ledger.
- Root scaffold — workspace, env example, MIT license, README.

Open questions carried into the build as decisions: Q7 system-chosen boundaries, Q8 dual modes, Q9 resurfacing ladder. Prototype evidence replaces further interview turns.

## Parking lot

Named during inception, to be asked in order when relevant:

1. **Source universe** — what "anything" includes, and what is out of scope on day one.
2. **Feed model** — what a feed is: a corpus, a query, a channel? How separate feeds coexist and how mixing works.
3. **Generation pipeline** — model calls, narration, visuals, caching, cost per reel, on-demand vs pre-generated.
4. **Playback UX** — vertical player vs queue vs scroll; what gestures mean; what a session looks like.
5. **Personal-first vs open-source shape** — single-user self-host, local-first, or multi-user service; what ships in the repo.
6. **Swift vs web client** — continue the Swift lineage or go web for reach.
7. **Source rights** — what happens when the source is copyrighted; what open-sourcing means for redistribution.
8. **Freshness** — compiled-once corpus vs continuously updating feed.
