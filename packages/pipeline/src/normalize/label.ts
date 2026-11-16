/**
 * A human label for an asset, used as the fallback slide text when a source
 * has no transcript (or is a picture). Uploads carry their own label; URLs
 * fall back to the last readable path segment.
 */
export function labelFromUri(uri: string): string | null {
  if (uri.startsWith("local:")) return null;
  try {
    const url = new URL(uri);
    const last = url.pathname.split("/").filter(Boolean).at(-1);
    if (last === undefined) return url.hostname;
    const decoded = decodeURIComponent(last).replace(/\.[^.]+$/, "");
    return decoded.replace(/[-_]+/g, " ").trim() || url.hostname;
  } catch {
    return null;
  }
}

export function assetLabel(
  label: string | null | undefined,
  uri: string,
  fallback: string,
): string {
  const named = label?.trim();
  if (named !== undefined && named.length > 0) return named;
  return labelFromUri(uri) ?? fallback;
}

export function clock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}
