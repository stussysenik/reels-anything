import type { Context } from "hono";
import type { z } from "zod";
import { ApiError } from "./errors";

export async function readJson<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  const body = await c.req.json().catch(() => {
    throw new ApiError("bad_request", "Body must be JSON");
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
      .join("; ");
    throw new ApiError("bad_request", message);
  }
  return parsed.data;
}

export function queryValue(c: Context, key: string): string | undefined {
  const value = c.req.query(key);
  return value === undefined || value === "" ? undefined : value;
}
