import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * Repo-root resolution keeps `file:` URLs stable no matter which workspace
 * directory a script runs from. Turso uses `libsql://` and passes through.
 */
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

export function resolveDatabaseUrl(raw: string): string {
  if (!raw.startsWith("file:")) return raw;
  const target = raw.slice("file:".length);
  return `file:${target.startsWith("/") ? target : resolve(repoRoot, target)}`;
}

const url = resolveDatabaseUrl(process.env.TURSO_DATABASE_URL ?? "file:.data/local.db");
if (url.startsWith("file:")) {
  mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
}

export const client = createClient({
  url,
  authToken: process.env.TURSO_AUTH_TOKEN || undefined,
});

export const db = drizzle(client, { schema });

export type Db = typeof db;
export type * from "./schema";
