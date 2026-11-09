import { NormalizeError } from "@reels/pipeline";
import {
  assertSafeUrl as pipelineAssertSafeUrl,
  guardedFetch as pipelineGuardedFetch,
  readCapped as pipelineReadCapped,
} from "@reels/pipeline/ssrf";
import { ApiError } from "./errors";

function translate(error: unknown): never {
  if (error instanceof NormalizeError) {
    if (error.code === "ssrf_blocked") throw new ApiError("unsafe_url", error.message);
    if (error.code === "too_large") throw new ApiError("too_large", error.message);
    throw new ApiError("normalize_failed", error.message);
  }
  throw error;
}

export async function assertSafeUrl(raw: string): Promise<URL> {
  try {
    return await pipelineAssertSafeUrl(raw);
  } catch (error) {
    return translate(error);
  }
}

export async function guardedFetch(
  raw: string,
  options: { signal?: AbortSignal } = {},
): Promise<{ response: Response; url: URL }> {
  try {
    return await pipelineGuardedFetch(raw, options);
  } catch (error) {
    return translate(error);
  }
}

export async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  try {
    return await pipelineReadCapped(response, maxBytes);
  } catch (error) {
    return translate(error);
  }
}
