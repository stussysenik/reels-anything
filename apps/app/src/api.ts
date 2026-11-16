import type { Range } from "@reels/core";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3001";

export function mediaUrl(assetId: string, uri: string): string {
  return uri.startsWith("local:") ? `${API_BASE_URL}/media/${assetId}` : uri;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !(init.body instanceof FormData)) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (response.status === 204) return undefined as T;
  const payload = (await response.json().catch(() => null)) as
    | { error?: { code?: string; message?: string } }
    | null;
  if (!response.ok) {
    throw new ApiError(
      payload?.error?.code ?? "internal",
      payload?.error?.message ?? response.statusText,
      response.status,
    );
  }
  return payload as T;
}

export type AssetKind = "video" | "audio" | "document" | "image" | "web" | "note";
export type FeedMode = "cover" | "extract";
export type SlideState = "unseen" | "covered" | "skipped";
export type BuildStatus = "draft" | "queued" | "generating" | "ready" | "failed";

export type AssetJson = {
  id: string;
  kind: AssetKind;
  label: string | null;
  uri: string;
  mime: string | null;
  status: "discovered" | "fetching" | "normalizing" | "ready" | "failed";
  durationMs: number | null;
  pageCount: number | null;
  contentKey: string | null;
  error: string | null;
  createdAt: number;
  readyAt: number | null;
};

export type ParseAnchor = {
  line?: number;
  t0?: number;
  t1?: number;
  page?: number;
  bbox?: readonly [number, number, number, number];
  dom?: string;
};

export type AssetDetail = AssetJson & {
  text: string | null;
  anchors: ParseAnchor[] | null;
  extractor: string | null;
  extractorVersion: string | null;
};

export type Feed = {
  id: string;
  name: string;
  defaultMode: FeedMode;
  createdAt: number;
  archivedAt: number | null;
};

export type Build = {
  id: string;
  feedId: string;
  mode: FeedMode;
  budgetMs: number | null;
  specHash: string;
  generator: string;
  status: BuildStatus;
  slideCount: number;
  error: string | null;
  createdAt: number;
  readyAt: number | null;
};

export type FeedSource = {
  assetId: string;
  ordinal: number;
  ranges: Range[];
  asset: Pick<AssetJson, "kind" | "label" | "uri" | "status" | "durationMs" | "pageCount">;
};

export type FeedListItem = Feed & {
  slideCount: number;
  coveredCount: number;
  dueCount: number;
  buildStatus: BuildStatus | null;
  latestBuildId: string | null;
  readyBuildId: string | null;
};

export type FeedDetail = Feed & {
  dueCount: number;
  sources: FeedSource[];
  builds: Build[];
};

export type Slide = {
  id: string;
  ordinal: number;
  assetId: string;
  start: number;
  end: number;
  unit: "time" | "page";
  headline: string | null;
  body: string | null;
  quote: string | null;
  anchors: ParseAnchor[];
  state: SlideState;
  source: { kind: AssetKind; uri: string; label: string | null };
};

export type SlidesResponse = {
  build: Build;
  slides: Slide[];
  selectedMs: number;
  totalMs: number;
};

export type SessionMode = "finish" | "skim" | "review";

export type SessionResponse = {
  mode: SessionMode;
  feedId: string;
  buildId: string | null;
  build?: Build;
  covered: number;
  total: number;
  due: number;
  slides: Slide[];
};

export type IngestFeedResponse = {
  feed: { url: string; title: string | null };
  assets: AssetJson[];
  skipped: number;
};

export type FeedSourceInput = { assetId: string; ranges: Range[] };

export type CreateFeedInput = {
  name: string;
  defaultMode: FeedMode;
  sources: FeedSourceInput[];
};

export const api = {
  listAssets: () => request<{ assets: AssetJson[] }>("/assets"),
  getAsset: (id: string) => request<AssetDetail>(`/assets/${id}`),
  createAsset: (input: { kind?: AssetKind; uri: string }) =>
    request<AssetJson>("/assets", { method: "POST", body: JSON.stringify(input) }),
  ingestFeed: (url: string, limit?: number) =>
    request<IngestFeedResponse>("/assets/feed", {
      method: "POST",
      body: JSON.stringify({ url, limit }),
    }),
  uploadAsset: (
    file: { uri: string; name: string; type: string; file?: Blob },
    durationMs?: number,
  ) => {
    const form = new FormData();
    if (file.file !== undefined) {
      form.append("file", file.file, file.name);
    } else {
      form.append("file", file as unknown as Blob);
    }
    if (durationMs !== undefined && durationMs > 0) {
      form.append("durationMs", String(Math.round(durationMs)));
    }
    return request<AssetJson>("/assets/upload", { method: "POST", body: form });
  },
  listFeeds: () => request<{ feeds: FeedListItem[] }>("/feeds"),
  getFeed: (id: string) => request<FeedDetail>(`/feeds/${id}`),
  createFeed: (input: CreateFeedInput) =>
    request<FeedDetail>("/feeds", { method: "POST", body: JSON.stringify(input) }),
  patchFeed: (id: string, input: { name?: string; defaultMode?: FeedMode }) =>
    request<Feed>(`/feeds/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteFeed: (id: string) => request<void>(`/feeds/${id}`, { method: "DELETE" }),
  duplicateFeed: (
    id: string,
    input: { ranges?: Range[]; mode?: FeedMode; budgetMs?: number | null } = {},
  ) =>
    request<FeedDetail>(`/feeds/${id}/duplicate`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  createBuild: (feedId: string, input: { mode?: FeedMode; budgetMs?: number | null } = {}) =>
    request<Build>(`/feeds/${feedId}/builds`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  retryBuild: (id: string) => request<Build>(`/builds/${id}/retry`, { method: "POST" }),
  getBuild: (id: string) => request<Build>(`/builds/${id}`),
  getSlides: (id: string) => request<SlidesResponse>(`/builds/${id}/slides`),
  getSession: (mode: SessionMode, feedId: string) =>
    request<SessionResponse>(`/session?mode=${mode}&feedId=${feedId}`),
  postProgress: (
    buildId: string,
    input: { slideId: string; state: Exclude<SlideState, "unseen">; positionMs?: number },
  ) =>
    request<{ slideId: string; state: SlideState; positionMs: number | null }>(
      `/builds/${buildId}/progress`,
      { method: "POST", body: JSON.stringify(input) },
    ),
};
