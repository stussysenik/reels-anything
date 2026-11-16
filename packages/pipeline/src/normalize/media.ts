import { contentKey, type ParseAnchor } from "@reels/core";
import { LECTURE_SEGMENTS, LECTURE_TEXT } from "../../fixtures/lecture";
import {
  readStream,
  type AssetRow,
  type NormalizedAsset,
  type Storage,
  type Transcriber,
} from "../adapters";
import { NormalizeError } from "../errors";
import { assetLabel, clock } from "./label";

export const MEDIA_EXTRACTOR = "transcriber";
export const MEDIA_EXTRACTOR_VERSION = "1";
export const TIMELINE_EXTRACTOR = "timeline";
export const TIMELINE_EXTRACTOR_VERSION = "1";

/** If duration cannot be probed, a clip is still playable as one 30 s reel. */
export const DEFAULT_MEDIA_DURATION_MS = 30_000;
/** Fallback slide length when no transcript provides its own utterance bounds. */
export const TIMELINE_SEGMENT_MS = 30_000;
/** Keeps a two-hour video from producing thousands of slides. */
export const MAX_TIMELINE_SLIDES = 200;

export function createMockTranscriber(): Transcriber {
  return async () => ({
    text: LECTURE_TEXT,
    anchors: LECTURE_SEGMENTS.map(({ t0, t1 }) => ({ t0, t1 })),
  });
}

export type OpenAITranscriberConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

type VerboseJson = {
  text?: string;
  segments?: Array<{ start: number; end: number; text: string }>;
};

export function createOpenAITranscriber(config: OpenAITranscriberConfig): Transcriber {
  return async (bytes, mime) => {
    const form = new FormData();
    form.set("file", new Blob([bytes as BlobPart], { type: mime }), "upload");
    form.set("model", config.model);
    form.set("response_format", "verbose_json");

    const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/audio/transcriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${config.apiKey}` },
      body: form,
    }).catch(() => {
      throw new NormalizeError("transcribe_failed", "Transcription request failed");
    });

    if (!response.ok) {
      throw new NormalizeError("transcribe_failed", `Transcription returned ${response.status}`);
    }

    const payload = (await response.json()) as VerboseJson;
    const segments = payload.segments ?? [];
    const text = segments
      .map((segment) => segment.text.replace(/\s+/g, " ").trim())
      .filter((segment) => segment.length > 0)
      .join("\n\n");
    if (text.length === 0 || segments.length === 0) {
      throw new NormalizeError("transcribe_failed", "Transcription returned no segments");
    }

    return {
      text,
      anchors: segments.map((segment) => ({
        t0: Math.round(segment.start * 1000),
        t1: Math.round(segment.end * 1000),
      })),
    };
  };
}

export type TranscriberConfig = {
  apiKey?: string;
  baseUrl: string;
  model: string;
};

/** No key means no ASR: callers fall back to a silent, time-sliced reel. */
export function createTranscriber(config: TranscriberConfig): Transcriber | undefined {
  if (!config.apiKey) return undefined;
  return createOpenAITranscriber({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
  });
}

type Timeline = {
  text: string;
  anchors: ParseAnchor[];
  durationMs: number;
};

/**
 * Deterministic fallback for media without captions or ASR. It slices the
 * finite clip into equal spans and labels each span with the source name and
 * its time range; the picture and sound are real, only the words are generic.
 */
export function timelineFor(asset: AssetRow): Timeline {
  const label = assetLabel(asset.label, asset.uri, "Clip");
  const durationMs =
    asset.durationMs !== null && asset.durationMs > 0
      ? asset.durationMs
      : DEFAULT_MEDIA_DURATION_MS;
  const count = Math.max(
    1,
    Math.min(MAX_TIMELINE_SLIDES, Math.ceil(durationMs / TIMELINE_SEGMENT_MS)),
  );
  const step = durationMs / count;

  const anchors: ParseAnchor[] = Array.from({ length: count }, (_, index) => ({
    t0: Math.round(index * step),
    t1: Math.round((index + 1) * step),
  }));

  const text = anchors
    .map(
      (anchor, index) =>
        `${label} ${index + 1}/${count} · ${clock(anchor.t0 ?? 0)}–${clock(anchor.t1 ?? 0)}`,
    )
    .join("\n\n");

  return { text, anchors, durationMs };
}

export async function normalizeMedia(
  asset: AssetRow,
  storage: Storage,
  transcriber?: Transcriber,
): Promise<NormalizedAsset> {
  if (transcriber !== undefined) {
    try {
      let bytes: Uint8Array = new Uint8Array();
      if (asset.uri.startsWith("local:")) {
        bytes = await readStream(await storage.open(asset.uri));
      }

      const result = await transcriber(bytes, asset.mime ?? "application/octet-stream");
      const text = result.text.trim();
      if (text.length > 0 && result.anchors.length > 0) {
        const durationMs =
          asset.durationMs ?? result.anchors.at(-1)?.t1 ?? DEFAULT_MEDIA_DURATION_MS;
        return {
          text,
          anchors: result.anchors,
          durationMs,
          pageCount: null,
          contentKey: contentKey(text),
          extractor: MEDIA_EXTRACTOR,
          extractorVersion: MEDIA_EXTRACTOR_VERSION,
        };
      }
    } catch {
      // An unavailable transcript must not make the media un-reel-able.
    }
  }

  const timeline = timelineFor(asset);
  return {
    text: timeline.text,
    anchors: timeline.anchors,
    durationMs: timeline.durationMs,
    pageCount: null,
    contentKey: contentKey(timeline.text),
    extractor: TIMELINE_EXTRACTOR,
    extractorVersion: TIMELINE_EXTRACTOR_VERSION,
  };
}
