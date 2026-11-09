export const NORMALIZE_ERROR_CODES = [
  "no_text",
  "no_transcript",
  "ssrf_blocked",
  "too_large",
  "fetch_failed",
  "invalid_input",
  "transcribe_failed",
  "unsupported_kind",
] as const;

export type NormalizeErrorCode = (typeof NORMALIZE_ERROR_CODES)[number];

export class NormalizeError extends Error {
  readonly code: NormalizeErrorCode;

  constructor(code: NormalizeErrorCode, message: string) {
    super(message);
    this.name = "NormalizeError";
    this.code = code;
  }
}
