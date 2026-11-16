import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NormalizeError } from "./errors";

const MAX_REDIRECTS = 3;

function isBlockedV4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return true;
  const [p0, p1, p2] = parts as [number, number, number, number];

  if (p0 === 0 || p0 === 10 || p0 === 127) return true;
  if (p0 === 100 && p1 >= 64 && p1 <= 127) return true;
  if (p0 === 169 && p1 === 254) return true;
  if (p0 === 172 && p1 >= 16 && p1 <= 31) return true;
  if (p0 === 192 && p1 === 168) return true;
  // Only the IETF block and TEST-NET-1 are special here: 192.0.66.0/24 is
  // ordinary public space (NASA among others) and must stay reachable.
  if (p0 === 192 && p1 === 0 && (p2 === 0 || p2 === 2)) return true;
  if (p0 === 198 && (p1 === 18 || p1 === 19)) return true;
  if (p0 === 198 && p1 === 51 && p2 === 100) return true;
  if (p0 === 203 && p1 === 0 && p2 === 113) return true;
  if (p0 >= 224) return true;
  return false;
}

function isBlockedV6(address: string): boolean {
  const normalized = address.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;

  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped?.[1] !== undefined) return isBlockedV4(mapped[1]);

  const first = parseInt(normalized.split(":")[0] ?? "", 16);
  if (Number.isNaN(first)) return true;
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xff00) === 0xff00) return true;
  return false;
}

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return isBlockedV4(address);
  if (family === 6) return isBlockedV6(address);
  return true;
}

export async function assertSafeUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new NormalizeError("ssrf_blocked", "Not a valid URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new NormalizeError("ssrf_blocked", `Scheme ${url.protocol} is not allowed`);
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) {
    if (isBlockedAddress(host)) throw new NormalizeError("ssrf_blocked", "Address is not public");
    return url;
  }

  const addresses = await lookup(host, { all: true }).catch(() => {
    throw new NormalizeError("ssrf_blocked", `Cannot resolve ${host}`);
  });
  if (addresses.length === 0) throw new NormalizeError("ssrf_blocked", `Cannot resolve ${host}`);
  if (addresses.some((entry) => isBlockedAddress(entry.address))) {
    throw new NormalizeError("ssrf_blocked", "Host resolves to a non-public address");
  }
  return url;
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export async function guardedFetch(
  raw: string,
  options: { signal?: AbortSignal } = {},
): Promise<{ response: Response; url: URL }> {
  let url = await assertSafeUrl(raw);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: options.signal,
      headers: { "user-agent": "reels-anything/0.1" },
    });

    if (!REDIRECTS.has(response.status)) {
      return { response, url };
    }

    const location = response.headers.get("location");
    if (location === null) throw new NormalizeError("ssrf_blocked", "Redirect without a location");
    if (hop === MAX_REDIRECTS) throw new NormalizeError("ssrf_blocked", "Too many redirects");
    url = await assertSafeUrl(new URL(location, url).href);
  }

  throw new NormalizeError("ssrf_blocked", "Too many redirects");
}

export async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new NormalizeError("too_large", `Body exceeds ${maxBytes} bytes`);

  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new NormalizeError("too_large", `Body exceeds ${maxBytes} bytes`);
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}
