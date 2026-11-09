/**
 * A pointer from the generated text back into the original asset.
 * One anchor per sentence or utterance; every field is optional because the
 * shape depends on the source kind.
 */
export type ParseAnchor = {
  /** Zero-based line index in the extracted text layer. */
  line?: number;
  /** Milliseconds from the start of time-based media. */
  t0?: number;
  /** Milliseconds at the end of the utterance. */
  t1?: number;
  /** Zero-based page index for documents. */
  page?: number;
  /** Page region in PDF points: [x, y, width, height]. */
  bbox?: readonly [number, number, number, number];
  /** CSS selector or DOM path for web sources. */
  dom?: string;
};
