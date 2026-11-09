import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import { z } from "zod";
import { FEED_MODES } from "./states";

export const rangeSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  unit: z.enum(["time", "page"]),
});

export const feedSpecSchema = z
  .object({
    version: z.literal(1),
    mode: z.enum(FEED_MODES),
    generator: z.string().min(1),
    budgetMs: z.number().int().positive().nullable(),
    sources: z
      .array(
        z.object({
          assetId: z.string().min(1),
          contentKey: z.string().min(1),
          ranges: z.array(rangeSchema).min(1),
        }),
      )
      .min(1),
  })
  .superRefine((spec, context) => {
    if (spec.mode === "cover" && spec.budgetMs !== null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMs"],
        message: "cover mode has no budget; it partitions its ranges",
      });
    }
    if (spec.mode === "extract" && spec.budgetMs === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMs"],
        message: "extract mode requires a budget",
      });
    }
  });

export type FeedSpec = z.infer<typeof feedSpecSchema>;

const sortValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry !== undefined) {
        sorted[key] = sortValue(entry);
      }
    }
    return sorted;
  }
  return value;
};

export function stableStringify(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

export function specHash(spec: FeedSpec): string {
  return bytesToHex(sha256(utf8ToBytes(stableStringify(spec))));
}
