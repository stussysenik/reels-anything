export const color = {
  paper: "#FAFAFA",
  ink: "#111111",
  muted: "#6F6F6F",
  hairline: "#E5E5E5",
  media: "#000000",
  state: "#B42318",
} as const;

/** Playback surface. Reels are cinema: the chrome sits on the picture. */
export const reel = {
  background: "#000000",
  surface: "#0C0C0C",
  text: "#FFFFFF",
  dim: "rgba(255,255,255,0.72)",
  faint: "rgba(255,255,255,0.46)",
  line: "rgba(255,255,255,0.22)",
  control: "rgba(0,0,0,0.30)",
  controlPressed: "rgba(255,255,255,0.18)",
  track: "rgba(255,255,255,0.26)",
} as const;

export const space = { xs: 8, sm: 10, md: 16, lg: 20, xl: 26 } as const;
export const type = { label: 11, meta: 12, body: 14, title: 17, hero: 28 } as const;
export const reelType = {
  headline: 26,
  body: 14,
  meta: 11,
  title: 13,
  counter: 12,
} as const;
export const radius = { hairline: 0, row: 2, media: 6, control: 22 } as const;
