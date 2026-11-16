import { storage } from "./storage";

/**
 * Audio and video need a finite extent before they can be ranged. ffprobe is
 * present on most development machines and reads either a stored file or a
 * remote URL through range requests; when it is missing or the file is
 * unreadable, the normalizer falls back to a default duration.
 */
export async function probeDurationMs(uri: string, mime: string | null): Promise<number | null> {
  if (mime === null) return null;
  if (!mime.startsWith("audio/") && !mime.startsWith("video/")) return null;

  const local = storage.isLocal(uri);
  if (!local && !/^https?:\/\//i.test(uri)) return null;
  const target = local ? storage.localPath(uri) : uri;

  try {
    const proc = Bun.spawn(
      [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=nw=1:nk=1",
        target,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Already exited.
      }
    }, local ? 8_000 : 12_000);

    const raw = await new Response(proc.stdout).text();
    await proc.exited;
    clearTimeout(timer);

    const seconds = Number(raw.trim());
    if (!Number.isFinite(seconds) || seconds <= 0) return null;
    return Math.round(seconds * 1000);
  } catch {
    return null;
  }
}
