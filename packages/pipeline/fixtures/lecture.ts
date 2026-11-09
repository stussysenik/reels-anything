/**
 * Original fixture text, dedicated to the public domain (CC0).
 * 94 segments of 30 s reconstruct a 47-minute lecture without bundling
 * third-party content; the mock transcriber reads this deterministically.
 */
export type LectureSegment = {
  text: string;
  t0: number;
  t1: number;
};

const CORPUS = [
  "A pendulum is any weight suspended from a fixed point so that it can swing freely under gravity.",
  "For small arcs, the time of one swing depends on the length of the string and the strength of gravity, not on the mass of the bob.",
  "Galileo noticed that a lamp swinging in the cathedral of Pisa kept a steady rhythm even as its arc grew smaller.",
  "That observation became the basis of the clock escapement, which counts swings and turns them into equal seconds.",
  "A longer pendulum swings more slowly, and the square of the period is proportional to the length.",
  "At the latitude of Paris, a pendulum of about one metre takes almost exactly one second to cross its lowest point and return.",
  "Temperature changes the length of the rod, and a metal rod that grows by a fraction of a millimetre will lose several seconds a day.",
  "Clockmakers answered with grids of brass and steel that expand in opposite directions and hold the effective length constant.",
  "The swing is also disturbed by the air, by the stiffness of the suspension, and by the uneven push of the escapement.",
  "Huygens showed that a pendulum forced to follow a cycloid can keep exactly equal periods regardless of the size of its arc.",
  "Mariners needed that regularity at sea, where a clock that drifted by minutes could put a ship far from its intended landfall.",
  "The modern clock is a conversation between a swinging weight and a mechanism that gives back exactly the energy the air takes away.",
] as const;

export const LECTURE_SEGMENT_MS = 30_000;
export const LECTURE_DURATION_MS = 2_820_000;

export const LECTURE_SEGMENTS: LectureSegment[] = Array.from({ length: 94 }, (_, index) => ({
  text: CORPUS[index % CORPUS.length] ?? CORPUS[0],
  t0: index * LECTURE_SEGMENT_MS,
  t1: (index + 1) * LECTURE_SEGMENT_MS,
}));

export const LECTURE_TEXT = LECTURE_SEGMENTS.map((segment) => segment.text).join("\n\n");
