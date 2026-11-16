import { mkdir, stat as fileStat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./env";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function storageRoot(): string {
  const configured = env.STORAGE_DIR;
  return resolve(configured.startsWith("/") ? configured : repoRoot, configured);
}

const filePath = (id: string): string => resolve(storageRoot(), id);

const mimePath = (id: string): string => resolve(storageRoot(), `${id}.mime`);

export type StoredFile = {
  size: number;
  mime: string;
};

export type StorageStream = StoredFile & {
  stream: ReadableStream;
  start: number;
  end: number;
};

export const storage = {
  async put(id: string, bytes: Uint8Array, mime: string): Promise<string> {
    await mkdir(storageRoot(), { recursive: true });
    await writeFile(filePath(id), bytes);
    await writeFile(mimePath(id), mime, "utf8");
    return `local:${id}`;
  },

  async stat(uri: string): Promise<StoredFile> {
    const id = idFromUri(uri);
    const info = await fileStat(filePath(id));
    const mime = await fileStat(mimePath(id)).then(
      () => Bun.file(mimePath(id)).text(),
      () => "application/octet-stream",
    );
    return { size: info.size, mime };
  },

  async open(uri: string, start?: number, end?: number): Promise<StorageStream> {
    const id = idFromUri(uri);
    const { size, mime } = await storage.stat(uri);
    const from = start ?? 0;
    const to = end === undefined ? size - 1 : Math.min(end, size - 1);
    if (from < 0 || from >= size || to < from) {
      throw new RangeError(`Invalid range ${from}-${to} for ${size} bytes`);
    }
    const blob = Bun.file(filePath(id)).slice(from, to + 1);
    return { stream: blob.stream(), size: to - from + 1, mime, start: from, end: to };
  },

  uri(id: string): string {
    return `local:${id}`;
  },

  localPath(uri: string): string {
    return filePath(idFromUri(uri));
  },

  isLocal(uri: string): boolean {
    return uri.startsWith("local:");
  },
};

function idFromUri(uri: string): string {
  if (!uri.startsWith("local:")) {
    throw new TypeError(`Not a local storage uri: ${uri}`);
  }
  const id = uri.slice("local:".length);
  if (id.includes("/") || id.includes("..")) {
    throw new TypeError("Invalid storage id");
  }
  return id;
}
