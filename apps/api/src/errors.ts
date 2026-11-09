export const API_ERROR_CODES = [
  "source_unparseable",
  "range_invalid",
  "spec_invalid",
  "asset_not_ready",
  "build_in_progress",
  "not_found",
  "normalize_failed",
  "author_failed",
  "unsafe_url",
  "too_large",
  "bad_request",
  "internal",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

const STATUS: Record<ApiErrorCode, number> = {
  source_unparseable: 422,
  range_invalid: 422,
  spec_invalid: 422,
  asset_not_ready: 409,
  build_in_progress: 409,
  not_found: 404,
  normalize_failed: 422,
  author_failed: 500,
  unsafe_url: 422,
  too_large: 413,
  bad_request: 400,
  internal: 500,
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status ?? STATUS[code];
  }
}

export const errorBody = (code: ApiErrorCode, message: string) => ({
  error: { code, message },
});
