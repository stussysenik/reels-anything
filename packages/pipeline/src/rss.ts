/**
 * Minimal RSS 2.0 / Atom reader. Feeds are the cheapest way to bring a real,
 * changing set of sources into the library, so parsing stays pure and testable:
 * callers fetch the bytes, this module turns them into links and enclosures.
 */

export type FeedItem = {
  title: string;
  link: string | null;
  enclosureUrl: string | null;
  enclosureType: string | null;
};

export type ParsedFeed = {
  title: string | null;
  items: FeedItem[];
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

const codePoint = (value: number, fallback: string): string => {
  if (!Number.isFinite(value) || value <= 0 || value > 0x10ffff) return fallback;
  try {
    return String.fromCodePoint(value);
  } catch {
    return fallback;
  }
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    const key = body.toLowerCase();
    if (key.startsWith("#x")) return codePoint(Number.parseInt(key.slice(2), 16), match);
    if (key.startsWith("#")) return codePoint(Number.parseInt(key.slice(1), 10), match);
    return ENTITIES[key] ?? match;
  });
}

const unwrapCdata = (value: string): string => value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");

export function cleanText(value: string): string {
  return decodeEntities(unwrapCdata(value).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

const tagText = (block: string, tag: string): string | null => {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  const raw = match?.[1];
  if (raw === undefined) return null;
  const text = cleanText(raw);
  return text.length === 0 ? null : text;
};

const attrOf = (attrs: string | undefined, name: string): string | null => {
  if (attrs === undefined) return null;
  const match = attrs.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  const raw = match?.[2] ?? match?.[3];
  return raw === undefined ? null : cleanText(raw);
};

const absolute = (value: string | null, base: string | null): string | null => {
  if (value === null || value.length === 0) return null;
  try {
    const url = new URL(value, base ?? undefined);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

/** Atom allows several links per entry; alternate wins over self and enclosure. */
function pickLink(block: string): string | null {
  const candidates: Array<{ href: string; rel: string | null }> = [];

  for (const match of block.matchAll(/<link\b([^>]*)>([\s\S]*?)<\/link>/gi)) {
    const href = cleanText(match[2] ?? "") || attrOf(match[1], "href") || "";
    if (href.length > 0) candidates.push({ href, rel: attrOf(match[1], "rel") });
  }

  for (const match of block.matchAll(/<link\b([^>]*)\/>/gi)) {
    const href = attrOf(match[1], "href");
    if (href !== null && href.length > 0) candidates.push({ href, rel: attrOf(match[1], "rel") });
  }

  const preferred = candidates.find((entry) => entry.rel === null || entry.rel === "alternate");
  return (preferred ?? candidates[0])?.href ?? null;
}

function pickEnclosure(block: string): { url: string; type: string | null } | null {
  for (const pattern of [/<enclosure\b([^>]*)\/?>/i, /<media:content\b([^>]*)\/?>/i]) {
    const match = block.match(pattern);
    if (match === null) continue;
    const url = attrOf(match[1], "url");
    if (url !== null) return { url, type: attrOf(match[1], "type") };
  }
  return null;
}

export function parseFeedXml(xml: string, baseUrl: string | null = null): ParsedFeed {
  const head = xml.split(/<(?:item|entry)\b/i)[0] ?? "";
  const title = tagText(head, "title");
  const items: FeedItem[] = [];
  const seen = new Set<string>();

  for (const match of xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const block = match[2] ?? "";
    const link = absolute(pickLink(block), baseUrl);
    const enclosure = pickEnclosure(block);
    const enclosureUrl = absolute(enclosure?.url ?? null, baseUrl);

    if (link === null && enclosureUrl === null) continue;
    if (link !== null) {
      if (seen.has(link)) continue;
      seen.add(link);
    }

    items.push({
      title: tagText(block, "title") ?? link ?? enclosureUrl ?? "Item",
      link,
      enclosureUrl,
      enclosureType: enclosure?.type ?? null,
    });
  }

  return { title, items };
}
