import type { FeedMode } from "@reels/core";
import type { Segment } from "./segment";

export type AuthoredSlide = {
  headline: string;
  body: string;
  quote: string | null;
};

export type Author = (units: Segment[], mode: FeedMode) => Promise<AuthoredSlide[]>;

const HEADLINE_LIMIT = 80;
const BODY_LIMIT = 280;

export const normalizeWhitespace = (text: string): string => text.replace(/\s+/g, " ").trim();

function sentences(text: string): string[] {
  const matches = normalizeWhitespace(text).match(/[^.!?]+[.!?]+|[^.!?]+$/g);
  return (matches ?? [text]).map((sentence) => sentence.trim()).filter(Boolean);
}

function firstWords(text: string, count: number): string {
  return normalizeWhitespace(text).split(" ").slice(0, count).join(" ");
}

function clampWords(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const sliced = text.slice(0, limit);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > 0 ? sliced.slice(0, lastSpace) : sliced).trim();
}

export function mockSlide(text: string): AuthoredSlide {
  const normalized = normalizeWhitespace(text);
  const parts = sentences(normalized);
  return {
    headline: clampWords(firstWords(normalized, 8), HEADLINE_LIMIT),
    body: clampWords(parts.slice(0, 2).join(" "), BODY_LIMIT),
    quote: parts[0] ?? normalized,
  };
}

export const mockAuthor: Author = async (units) => units.map((unit) => mockSlide(unit.text));

export function checkAuthored(slide: AuthoredSlide, unitText: string): string[] {
  const problems: string[] = [];
  if (slide.headline.length === 0 || slide.headline.length > HEADLINE_LIMIT) {
    problems.push(`headline must be 1-${HEADLINE_LIMIT} characters`);
  }
  if (slide.body.length === 0 || slide.body.length > BODY_LIMIT) {
    problems.push(`body must be 1-${BODY_LIMIT} characters`);
  }
  if (slide.quote !== null) {
    const quote = normalizeWhitespace(slide.quote);
    const text = normalizeWhitespace(unitText);
    if (quote.length === 0 || !text.includes(quote)) {
      problems.push("quote is not an exact substring of the unit text");
    }
  }
  return problems;
}

export type AuthorConfig = {
  apiKey?: string;
  baseUrl: string;
  model: string;
};

const BATCH = 40;

type RawSlide = { headline?: unknown; body?: unknown; quote?: unknown };

function coerce(raw: RawSlide): AuthoredSlide | null {
  if (typeof raw.headline !== "string" || typeof raw.body !== "string") return null;
  const quote = raw.quote === null || raw.quote === undefined
    ? null
    : typeof raw.quote === "string"
      ? raw.quote
      : undefined;
  if (quote === undefined) return null;
  return { headline: raw.headline.trim(), body: raw.body.trim(), quote };
}

async function attempt(
  units: Segment[],
  mode: FeedMode,
  config: Required<AuthorConfig>,
): Promise<AuthoredSlide[] | null> {
  const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "Return JSON {\"slides\":[{\"headline\":string,\"body\":string,\"quote\":string|null}]} in the same order as the units. " +
            "headline <= 80 characters, body <= 280 characters, quote must copy an exact sentence from the unit text.",
        },
        {
          role: "user",
          content: JSON.stringify({
            mode,
            units: units.map((unit, index) => ({ index, text: unit.text })),
          }),
        },
      ],
    }),
  }).catch(() => null);

  if (response === null || !response.ok) return null;

  const payload = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>;
  } | null;
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }

  const rawSlides = Array.isArray(parsed)
    ? parsed
    : typeof parsed === "object" && parsed !== null && "slides" in parsed
      ? (parsed as { slides: unknown }).slides
      : null;

  if (!Array.isArray(rawSlides)) return null;
  return rawSlides.map((raw) => coerce(raw as RawSlide)).filter((slide): slide is AuthoredSlide => slide !== null);
}

export function createAuthor(config: AuthorConfig): Author {
  if (!config.apiKey) return mockAuthor;
  const required = { apiKey: config.apiKey, baseUrl: config.baseUrl, model: config.model };

  return async (units, mode) => {
    const results: AuthoredSlide[] = [];
    for (let offset = 0; offset < units.length; offset += BATCH) {
      const batch = units.slice(offset, offset + BATCH);
      let candidate = await attempt(batch, mode, required);

      const acceptable =
        candidate !== null &&
        candidate.length === batch.length &&
        candidate.every((slide, index) => {
          const unit = batch[index];
          return unit !== undefined && checkAuthored(slide, unit.text).length === 0;
        });

      if (!acceptable) {
        candidate = await attempt(batch, mode, required);
      }

      batch.forEach((unit, index) => {
        const slide = candidate?.[index];
        const usable = slide !== undefined && checkAuthored(slide, unit.text).length === 0;
        results.push(usable ? slide : mockSlide(unit.text));
      });
    }
    return results;
  };
}
