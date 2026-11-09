import { contentKey } from "@reels/core";
import { LECTURE_SEGMENTS, LECTURE_TEXT } from "../../fixtures/lecture";
import { readStream, type AssetRow, type NormalizedAsset, type Storage, type Transcriber } from "../adapters";
import { NormalizeError } from "../errors";

export const MEDIA_EXTRACTOR = "transcriber";
export const MEDIA_EXTRACTOR_VERSION = "1";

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

export function createTranscriber(config: TranscriberConfig): Transcriber {
  if (config.apiKey) {
    return createOpenAITranscriber({
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
    });
  }
  return createMockTranscriber();
}

export async function normalizeMedia(
  asset: AssetRow,
  storage: Storage,
  transcriber: Transcriber,
): Promise<NormalizedAsset> {
  let bytes: Uint8Array = new Uint8Array();
  if (asset.uri.startsWith("local:")) {
    bytes = await readStream(await storage.open(asset.uri));
  }

  const result = await transcriber(bytes, asset.mime ?? "application/octet-stream");
  const text = result.text.trim();
  if (text.length === 0) {
    throw new NormalizeError("no_transcript", "Transcription produced no text");
  }

  const durationMs = result.anchors.at(-1)?.t1 ?? asset.durationMs ?? null;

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
