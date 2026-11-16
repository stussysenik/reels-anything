import { contentKey, type ParseAnchor } from "@reels/core";
import { extractText, getDocumentProxy } from "unpdf";
import { readStream, type AssetRow, type NormalizedAsset, type Storage } from "../adapters";
import { NormalizeError } from "../errors";
import { guardedFetch, readCapped } from "../ssrf";

export const PDF_EXTRACTOR = "unpdf";
export const PDF_EXTRACTOR_VERSION = "1";
const PDF_LIMIT = 32 * 1024 * 1024;

export type PdfBytesFetcher = (url: string) => Promise<Uint8Array>;

const defaultFetcher: PdfBytesFetcher = async (url) => {
  const { response } = await guardedFetch(url);
  if (!response.ok) {
    throw new NormalizeError("fetch_failed", `Fetch returned ${response.status}`);
  }
  return readCapped(response, PDF_LIMIT);
};

export type PdfNormalizeDeps = {
  fetchBytes?: PdfBytesFetcher;
};

export async function normalizePdf(
  asset: AssetRow,
  storage: Storage,
  deps: PdfNormalizeDeps = {},
): Promise<NormalizedAsset> {
  let bytes: Uint8Array;
  if (asset.uri.startsWith("local:")) {
    bytes = await readStream(await storage.open(asset.uri));
  } else {
    if (!/^https?:\/\//i.test(asset.uri)) {
      throw new NormalizeError("invalid_input", "Unsupported document location");
    }
    bytes = await (deps.fetchBytes ?? defaultFetcher)(asset.uri);
  }

  const document = await getDocumentProxy(bytes).catch(() => {
    throw new NormalizeError("no_text", "PDF could not be read");
  });
  const { totalPages, text } = await extractText(document, { mergePages: false });

  const pages = text.map((page) => page.trim().replace(/\n{2,}/g, "\n"));
  if (pages.every((page) => page.length === 0)) {
    throw new NormalizeError("no_text", "PDF has no extractable text");
  }

  const joined = pages.join("\n\n");
  const anchors: ParseAnchor[] = pages.map((_, page) => ({ page }));

  return {
    text: joined,
    anchors,
    durationMs: null,
    pageCount: totalPages,
    contentKey: contentKey(joined),
    extractor: PDF_EXTRACTOR,
    extractorVersion: PDF_EXTRACTOR_VERSION,
  };
}
