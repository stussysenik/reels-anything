import type { AssetJson, AssetKind, Slide } from "@/api";

export const KIND_LABEL: Record<AssetKind, string> = {
  note: "Note",
  web: "Web",
  document: "PDF",
  image: "Image",
  audio: "Audio",
  video: "Video",
};

export function assetName(
  asset: Pick<AssetJson, "kind" | "uri"> & { label?: string | null },
): string {
  const label = asset.label?.trim();
  if (label !== undefined && label.length > 0) {
    return label.length > 64 ? `${label.slice(0, 63)}…` : label;
  }
  if (asset.kind === "note") {
    const line = asset.uri.split("\n")[0]?.trim() ?? "";
    return line.length > 48 ? `${line.slice(0, 47)}…` : line || "Note";
  }
  if (asset.kind === "web") {
    try {
      return new URL(asset.uri).hostname.replace(/^www\./, "");
    } catch {
      return asset.uri;
    }
  }
  if (asset.uri.startsWith("local:")) return KIND_LABEL[asset.kind];
  const segment = asset.uri.split(/[/\\?]/).filter(Boolean).pop();
  const named = segment?.replace(/\.[a-z0-9]{1,8}$/i, "").replace(/[-_]+/g, " ");
  return named === undefined || named.length === 0 ? KIND_LABEL[asset.kind] : named;
}

export function sourceName(source: Slide["source"]): string {
  const label = source.label?.trim();
  return label !== undefined && label.length > 0 ? label : KIND_LABEL[source.kind];
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function extentValue(asset: Pick<AssetJson, "kind" | "durationMs" | "pageCount">): string {
  if (asset.kind === "document") {
    return asset.pageCount === null ? "—" : `${asset.pageCount} pages`;
  }
  return asset.durationMs === null ? "—" : formatDuration(asset.durationMs);
}

export function formatDate(ms: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
    new Date(ms),
  );
}

/** A slide's place in its original: page or clock range. */
export function positionValue(slide: Pick<Slide, "unit" | "start" | "end">): string {
  if (slide.unit === "page") return `Page ${slide.start + 1}`;
  return `${formatDuration(slide.start)}–${formatDuration(slide.end)}`;
}

/** YouTube links cannot be handed to expo-video; they get a poster instead. */
export function youtubeId(uri: string): string | null {
  try {
    const url = new URL(uri);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id !== undefined && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (!host.endsWith("youtube.com") && !host.endsWith("youtube-nocookie.com")) return null;
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] === "watch") {
      const id = url.searchParams.get("v");
      return id !== null && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (segments[0] === "shorts" || segments[0] === "embed") {
      const id = segments[1];
      return id !== undefined && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function youtubePoster(uri: string): string | null {
  const id = youtubeId(uri);
  return id === null ? null : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
