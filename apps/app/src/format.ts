import type { AssetJson, AssetKind } from "@/api";

export const KIND_LABEL: Record<AssetKind, string> = {
  note: "Note",
  web: "Web",
  document: "PDF",
  image: "Image",
  audio: "Audio",
  video: "Video",
};

export function assetName(asset: Pick<AssetJson, "kind" | "uri">): string {
  if (asset.kind === "note") {
    const line = asset.uri.split("\n")[0]?.trim() ?? "";
    return line.length > 48 ? `${line.slice(0, 47)}…` : line || "Note";
  }
  if (asset.kind === "web") {
    try {
      return new URL(asset.uri).host;
    } catch {
      return asset.uri;
    }
  }
  const segment = asset.uri.split(/[/\\?]/).filter(Boolean).pop();
  return segment === undefined || segment.length === 0 ? KIND_LABEL[asset.kind] : segment;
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
