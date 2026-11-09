# 04 — Expo app

Scaffold in T6:

```bash
bunx create-expo-app@latest apps/app
bun add expo-video expo-audio expo-image @tanstack/react-query
```

Delete the starter screens. Keep the Expo Router default template.

## Routes

```
app/_layout.tsx            QueryClientProvider, stack, tokens, safe area
app/(tabs)/_layout.tsx     Feeds · Media — text labels, hairline, no icons
app/(tabs)/index.tsx       Feeds: stacked list, Add row, long-press actions
app/(tabs)/media.tsx       Media: every asset once, status value, ranges
app/add.tsx                Add feed: source panel → ranges → mode/budget
app/feed/[id].tsx          Feed: title, values, variants, Start
app/session/[id].tsx       Full-screen vertical pager (?mode=finish|skim|review)
app/source/[assetId].tsx   Original at an anchor (?start=&end=)
```

## State

- TanStack Query for all server state. Poll `GET /builds/:id` every 1.5 s while `queued | generating`.
- No global UI store. Screen-local `useReducer` for selection flows.
- API client in `apps/app/src/api.ts`: one typed function per route. Base URL from `EXPO_PUBLIC_API_URL`.

## Components

```
components/Hairline.tsx       1px rule; the only separator
components/Row.tsx            label + value, 44pt hit target, hairline bottom
components/Value.tsx          right-aligned state value (Covered 12/34, Due 4)
components/ModeSelector.tsx   Finish · Skim · Review; active = 1px underline
components/FeedPlayer.tsx     FlatList pager, pagingEnabled, windowSize 3
components/SlideView.tsx      switch on source kind + unit
components/SourceAction.tsx   "Source" command, opens the anchor
components/SkipAction.tsx     explicit skip; writes progress=skipped
components/EmptyRow.tsx       the real structure with zero rows
```

## Slide rendering

| Source | Slide body | Source sheet |
|---|---|---|
| video + time | headline/body over muted frame; range plays on active index | expo-video at `start`, pause at `end` |
| audio + time | headline/body on monochrome cover; range plays | expo-audio at `start` |
| document + page | headline/quote; page number as value | extracted page text, page value |
| image | image, contained, captions | full image |
| web | headline + quote | article text at the anchored paragraph |
| note | headline + text | note |

Playback rules:

- Only the active slide plays. `onViewableItemsChanged` sets the active index.
- Video/audio `timeUpdate` at `end` pauses and writes `covered`.
- Text slides write `covered` after 3 s of active dwell.
- Preload the next two slides' source URIs. Never keep more than three players warm.
- App background pauses playback; foreground resumes only the active slide.

## Design tokens

`packages/ui/src/tokens.ts`:

```ts
export const color = {
  paper: "#FAFAFA",
  ink: "#111111",
  muted: "#6F6F6F",
  hairline: "#E5E5E5",
  media: "#000000",
  state: "#B42318",
} as const;

export const space = { xs: 8, sm: 10, md: 16, lg: 20, xl: 26 } as const;
export const type = { label: 11, meta: 12, body: 14, title: 17, hero: 28 } as const;
export const radius = { hairline: 0, row: 2, media: 6 } as const;
```

Rules:

- `state` marks live/failed only, never the sole cue; pair with a value.
- No shadows, no cards, no gradients. Rows are separated by a hairline, not a container.
- Screen titles state the object: `Feeds`, `Media`, `Add feed`.
- Commands are ≤2 words: `Add feed`, `Build`, `Duplicate shorter`, `Skip`, `Source`.

## Feeds screen

- Title row `Feeds`; rows of name + date; `Add feed` last row at the same height.
- With zero feeds, `Add feed` is the only row. No explanatory sentence.
- Row value during generation: `Generating` in the date position.
- Long-press: `Rename`, `Duplicate shorter`, `Delete`.
- Tap opens `feed/[id]`.

## Add feed

1. Source panel: search field, `Add sources`, `Create note`, source entries. This is the NotebookLM shape, monochrome.
2. Range step: each asset shows its full extent; drag start/end handles or type values. URL media is playable while selecting.
3. Mode step: `Finish` (no budget) or `Skim` (budget values 3, 10, 30, 60 minutes).
4. `Build`. Returns to Feeds with `Generating`.

## Session

- Entry: `Start` on the feed screen opens a mode sheet; default = feed default.
- `Finish`: all slides of the cover build. `Skim`: all slides of the extract build. `Review`: due slides first, then resume; disabled when `Due 0`.
- Header values: `Covered 12/34`, `Due 4`. Exit is a command, not a sentence.
- Swipe advances; a fast fling settles on the next page. The Skip action is explicit.

## Accessibility

- Every icon has a text label; v0 uses text-only controls.
- Video slides carry captions when the source has them; otherwise the quote is the caption.
- Focus order follows the vertical pager. Reduced motion disables settle animation.
- Contrast: ink on paper is 17.9:1; muted is 4.6:1 and never used below 12px.
