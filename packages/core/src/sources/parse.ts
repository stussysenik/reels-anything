export const SOURCE_KINDS = ["youtube_video", "youtube_playlist", "image", "web_page"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export type ParsedSource = {
  kind: SourceKind;
  ref: string;
};

export const SOURCE_PARSE_ERRORS = [
  "empty",
  "not_a_url",
  "youtube_channel_unsupported",
  "unsupported_host",
  "unrecognized",
] as const;
export type SourceParseErrorCode = (typeof SOURCE_PARSE_ERRORS)[number];

export type SourceParseError = {
  code: SourceParseErrorCode;
  message: string;
  context?: string;
};

export type SourceParseResult =
  | { ok: true; source: ParsedSource }
  | { ok: false; error: SourceParseError };

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "heic",
  "heif",
  "bmp",
  "tiff",
  "avif",
]);

const YOUTUBE_HOSTS = ["youtube.com", "youtu.be", "youtube-nocookie.com"] as const;

const MESSAGES: Record<SourceParseErrorCode, string> = {
  empty: "Paste a link to add a source.",
  not_a_url: "That doesn't look like a link.",
  youtube_channel_unsupported: "Channels aren't supported yet — paste a video or playlist link.",
  unsupported_host: "That host isn't a supported source yet.",
  unrecognized: "Couldn't recognize that link.",
};

const fail = (code: SourceParseErrorCode, context?: string): SourceParseResult => ({
  ok: false,
  error: {
    code,
    message: code === "unsupported_host" && context ? `"${context}" isn't a supported source yet.` : MESSAGES[code],
    ...(context === undefined ? {} : { context }),
  },
});

const ok = (kind: SourceKind, ref: string): SourceParseResult => ({ ok: true, source: { kind, ref } });

const isYouTubeHost = (bareHost: string): boolean =>
  YOUTUBE_HOSTS.some((host) => bareHost === host || bareHost.endsWith(`.${host}`));

const isValidVideoId = (candidate: string | null | undefined): candidate is string =>
  typeof candidate === "string" && /^[A-Za-z0-9_-]{11}$/.test(candidate);

const normalizeUrl = (trimmed: string): URL | null => {
  try {
    if (trimmed.includes("://")) {
      return new URL(trimmed);
    }
    const head = trimmed.split("/")[0] ?? trimmed;
    const tld = head.split(".").at(-1) ?? "";
    if (!head.includes(".") || tld.length < 2 || !/^[A-Za-z]+$/.test(tld)) {
      return null;
    }
    return new URL(`https://${trimmed}`);
  } catch {
    return null;
  }
};

const classifyYouTube = (url: URL, bareHost: string): SourceParseResult => {
  const segments = url.pathname.split("/").filter(Boolean);
  const first = segments[0]?.toLowerCase();

  if (bareHost === "youtu.be") {
    const id = segments[0];
    return isValidVideoId(id) ? ok("youtube_video", id) : fail("unrecognized");
  }

  if (first !== undefined && (first === "channel" || first === "c" || first === "user" || first.startsWith("@"))) {
    return fail("youtube_channel_unsupported");
  }

  if (first === "watch") {
    const id = url.searchParams.get("v");
    if (isValidVideoId(id)) return ok("youtube_video", id);
  }

  if (first === "shorts" || first === "embed") {
    const id = segments[1];
    if (isValidVideoId(id)) return ok("youtube_video", id);
  }

  if (first === "playlist") {
    const list = url.searchParams.get("list");
    if (list !== null && list.length > 0) return ok("youtube_playlist", list);
  }

  return fail("unrecognized");
};

export function parseSource(raw: string): SourceParseResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return fail("empty");
  if (/\s/.test(trimmed)) return fail("not_a_url");

  const url = normalizeUrl(trimmed);
  if (url === null) return fail("not_a_url");

  const scheme = url.protocol.replace(/:$/, "").toLowerCase();
  if (scheme !== "http" && scheme !== "https") return fail("unsupported_host", scheme);

  const host = url.hostname.toLowerCase();
  const bareHost = host.startsWith("www.") ? host.slice(4) : host;

  if (isYouTubeHost(bareHost)) return classifyYouTube(url, bareHost);

  const lastSegment = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
  const extension = lastSegment.includes(".") ? lastSegment.split(".").at(-1)?.toLowerCase() : undefined;
  if (extension !== undefined && IMAGE_EXTENSIONS.has(extension)) {
    return ok("image", url.href);
  }

  return ok("web_page", url.href);
}
