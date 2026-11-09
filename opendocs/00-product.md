# 00 — Product v0

One line: **turn any finite source into a vertical feed of slides that always resolve back to the source.**

## Objects

- **Asset** — one immutable source: URL, upload, page, or note. Finite duration or page count. Text layer + anchors + original.
- **Range** — `{ start, end, unit: 'time' | 'page' }` inside an asset. The scope of considered material.
- **Feed** — a name, a source list with ranges, and a default mode. Immutable once built; a change is a new feed or a new build.
- **Build (variant)** — the generated cut for a `FeedSpec`. Deterministic structure, versioned content, immutable once ready.
- **Slide** — one content unit. Maps to one contiguous interval inside a selected range. Carries headline, body, and anchors.
- **Session** — one mode × one scope. Selects a build; never mutates it.

## Modes

| Session | Build mode | Semantics |
|---|---|---|
| Finish | cover | Slides partition the selected ranges. Completion is provable. Used for mastery and finishing a lecture. |
| Skim | extract | Slides are subsets of the ranges, bounded by a visible budget in minutes. Omissions are visible. |
| Review | any built variant | Due slides first, then resume. Review spans all feeds. |

The feed stores a frozen default mode. The session may switch lens among built variants; switching never rebuilds or mutates.

## Screens

1. **Feeds** — stacked vertical list. Name + date per row. `Add feed` is the last row, same height. Long-press: Rename, Duplicate shorter, Delete.
2. **Add** — NotebookLM-shaped source panel: search field, Add sources, Create note, source-type entries. A range step follows source selection, then mode/budget, then build.
3. **Media** — every asset once. URL-based media streams; uploads keep one file. Ranges are pointers, never copies.
4. **Feed** — vertical pager of slides. Source action opens the anchor in the Media view. Mode selector: `Finish · Skim · Review`. Values: `Covered 12/34`, `Due 4`.
5. **Source sheet** — the original at its anchor: video at `t0–t1`, PDF page and bbox, web DOM range, note text.

## Invariants

- Media is finite and VOD. No live streams, no unbounded sources.
- Sources are immutable. Text layers are snapshotted; determinism depends on the snapshot, not a live URL.
- Cover builds partition their ranges: no gaps, no overlaps.
- Extract builds stay inside their ranges and inside the budget; omissions are visible.
- Every slide interval is contained in a selected range and maps to anchors in the source.
- Ready builds never mutate. A new spec hash is a new build.
- Skipped is recorded, never counted as Covered.

## Design

Scandinavian concrete, taken literally:

- Black and white; hairlines; no fills that repeat a line.
- No redundant elements or strings. A title states what the thing is.
- Each surface strips to its essential element.
- Mono is the interface; state is a value, not a colour. Colour only where it marks live status, and never as the only signal.
- Density: 11/12/14px chrome, 44pt tap targets, 8/10/16/20/26 spacing scale, 1px hairlines, 2–6px radii.
- Accessibility is not decoration: labels, captions, and non-colour state cues survive every rule above.

## Learning loop (v0: proposed, built in T10)

- Every covered slide gets a memory record and a due date on a fixed ladder: 1, 3, 7, 21, 60 days.
- Review opens with due slides, then returns to the feed position.
- No rating UI. FSRS replaces the ladder only when watch-through provides a usable signal.
- `Covered` and `Due` are separate values; mastery is not claimed until a slide returns and is watched again.

## Non-goals v0

Live media, collaboration, multi-tenant auth, TTS/narration, video export, offline downloads, DRM sources, feed-of-feeds mixing beyond Review scope, web clipping beyond one article per URL.
