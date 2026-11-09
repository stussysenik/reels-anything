import { contentKey, type ParseAnchor } from "@reels/core";
import { extractText, getDocumentProxy } from "unpdf";
import { readStream, type AssetRow, type NormalizedAsset, type Storage } from "../adapters";
import { NormalizeError } from "../errors";

export const PDF_EXTRACTOR = "unpdf";
export const PDF_EXTRACTOR_VERSION = "1";

export async function normalizePdf(asset: AssetRow, storage: Storage): Promise<NormalizedAsset> {
  if (!asset.uri.startsWith("local:")) {
    throw new NormalizeError("invalid_input", "Documents must be uploaded files");
  }

  const bytes = await readStream(await storage.open(asset.uri));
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
