import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { contentKey } from "@reels/core";
import type { AssetRow, NormalizedAsset } from "../adapters";
import { NormalizeError } from "../errors";
import { guardedFetch, readCapped } from "../ssrf";
import { timedAnchors } from "./text-time";

export const WEB_EXTRACTOR = "readability";
export const WEB_EXTRACTOR_VERSION = "1";
const HTML_LIMIT = 10 * 1024 * 1024;

export type HtmlFetcher = (url: string, signal: AbortSignal) => Promise<string>;

const defaultFetcher: HtmlFetcher = async (url, signal) => {
  const { response } = await guardedFetch(url, { signal });
  if (!response.ok) {
    throw new NormalizeError("fetch_failed", `Fetch returned ${response.status}`);
  }
  const bytes = await readCapped(response, HTML_LIMIT);
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
};

export type WebNormalizeDeps = {
  fetchHtml?: HtmlFetcher;
};

function extractBlocks(content: string | null | undefined, fallback: string): string[] {
  if (content) {
    const { document } = parseHTML(content);
    const blocks = Array.from(document.querySelectorAll("p, li, blockquote, pre, h1, h2, h3, h4"))
      .map((element) => element.textContent?.replace(/\s+/g, " ").trim() ?? "")
      .filter((text) => text.length > 0);
    const deduped = blocks.filter((text, index) => blocks[index - 1] !== text);
    if (deduped.length > 0) return deduped;
  }
  return fallback
    .split(/\n+/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph.length > 0);
}

export async function normalizeWeb(
  asset: AssetRow,
  signal: AbortSignal,
  deps: WebNormalizeDeps = {},
): Promise<NormalizedAsset> {
  const fetchHtml = deps.fetchHtml ?? defaultFetcher;
  const html = await fetchHtml(asset.uri, signal);

  const { document } = parseHTML(html);
  const article = new Readability(document as unknown as Document).parse();
  if (!article) throw new NormalizeError("no_text", "Article extraction found no content");

  const paragraphs = extractBlocks(article.content, article.textContent ?? "");
  if (paragraphs.length === 0) throw new NormalizeError("no_text", "Article extraction found no text");

  const text = paragraphs.join("\n\n");
  const { anchors, durationMs } = timedAnchors(paragraphs);
  return {
    text,
    anchors,
    durationMs,
    pageCount: null,
    contentKey: contentKey(text),
    extractor: WEB_EXTRACTOR,
    extractorVersion: WEB_EXTRACTOR_VERSION,
  };
}
