import type { Range } from "@reels/core";

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3001";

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
  const response = await fetch(`${BASE_URL}${path}`, { ...init, headers });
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

export type AssetKind = "note" | "web" | "pdf" | "youtube" | "audio" | "video";
export type FeedMode = "cover" | "extract";
export type SlideState = "unseen" | "covered" | "skipped";

export type AssetJson = {
  id: string;
  kind: AssetKind;
  uri: string;
  mime: string | null;
  status: "processing" | "ready" | "failed";
  durationMs: number | null;
  pageCount: number | null;
  contentKey: string | null;
  error: string | null;
  createdAt: string;
  readyAt: string | null;
};

export type AssetDetail = AssetJson & {
  text: string | null;
  anchors: Array<{ at: number; text: string }> | null;
  extractor: string | null;
  extractorVersion: string | null;
};

export type Feed = {
  id: string;
  name: string;
  defaultMode: FeedMode;
  createdAt: string;
  archivedAt: string | null;
};

export type Build = {
  id: string;
  feedId: string;
  specHash: string;
  mode: FeedMode;
  status: "queued" | "running" | "ready" | "failed";
  slideCount: number;
  selectedMs: number;
  totalMs: number;
  error: string | null;
  createdAt: string;
  readyAt: string | null;
};

export type FeedSource = {
  assetId: string;
  ordinal: number;
  ranges: Range[];
  asset: Pick<AssetJson, "id" | "kind" | "uri" | "status" | "durationMs" | "pageCount">;
};

export type FeedListItem = Feed & {
  slideCount: number;
  coveredCount: number;
  dueCount: number;
  buildStatus: Build["status"] | null;
  latestBuildId: string | null;
};

export type FeedDetail = Feed & { sources: FeedSource[]; builds: Build[] };

export type Slide = {
  index: number;
  title: string | null;
  body: string | null;
  quote: string | null;
  anchors: Array<{ at: number; text: string }>;
  state: SlideState | null;
  source: { kind: AssetKind; uri: string } | null;
};

export type SlidesResponse = {
  build: Build;
  slides: Slide[];
  selectedMs: number;
  totalMs: number;
};

export type SourceInput = { uri: string; kind?: AssetKind };
export type RangeInput = { start: number; end: number; unit: "time" | "page"; assetId?: string };

export type CreateFeedInput = {
  name: string;
  defaultMode?: FeedMode;
  sources: SourceInput[];
  ranges?: RangeInput[];
};

export const api = {
  listAssets: () => request<{ assets: AssetJson[] }>("/assets"),
  getAsset: (id: string) => request<AssetDetail>(`/assets/${id}`),
  createAsset: (input: { kind?: AssetKind; uri: string }) =>
    request<AssetJson>("/assets", { method: "POST", body: JSON.stringify(input) }),
  uploadAsset: (file: { uri: string; name: string; type: string }) => {
    const form = new FormData();
    form.append("file", file as unknown as Blob);
    return request<AssetJson>("/assets/upload", { method: "POST", body: form });
  },
  listFeeds: () => request<{ feeds: FeedListItem[] }>("/feeds"),
  getFeed: (id: string) => request<FeedDetail>(`/feeds/${id}`),
  createFeed: (input: CreateFeedInput) =>
    request<FeedDetail>("/feeds", { method: "POST", body: JSON.stringify(input) }),
  patchFeed: (id: string, input: { name?: string; defaultMode?: FeedMode }) =>
    request<Feed>(`/feeds/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteFeed: (id: string) => request<void>(`/feeds/${id}`, { method: "DELETE" }),
  duplicateFeed: (id: string, input: { name?: string } = {}) =>
    request<FeedDetail>(`/feeds/${id}/duplicate`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  createBuild: (feedId: string, input: { mode?: FeedMode; budgetMs?: number } = {}) =>
    request<Build>(`/feeds/${feedId}/builds`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  retryBuild: (id: string) => request<Build>(`/builds/${id}/retry`, { method: "POST" }),
  getBuild: (id: string) => request<Build>(`/builds/${id}`),
  getSlides: (id: string) => request<SlidesResponse>(`/builds/${id}/slides`),
  postProgress: (
    buildId: string,
    input: {
      slides: Array<{ index: number; state: Exclude<SlideState, "unseen"> }>;
      position?: number;
    },
  ) =>
    request<{ updated: number }>(`/builds/${buildId}/progress`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
};
