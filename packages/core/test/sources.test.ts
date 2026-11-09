import { describe, expect, test } from "bun:test";
import { parseSource, SOURCE_KINDS, SOURCE_PARSE_ERRORS } from "../src/sources/parse";

describe("parseSource — classifier", () => {
  test.each([
    ["", "empty"],
    ["   \n\t ", "empty"],
    ["youtube channel of foo", "not_a_url"],
    ["hello", "not_a_url"],
    ["https://", "not_a_url"],
    ["ftp://example.com/lecture.mp4", "unsupported_host"],
  ] as const)("%p → %p", (input, code) => {
    const result = parseSource(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(code);
  });

  test("scheme-less host becomes https", () => {
    const result = parseSource("example.com/page");
    expect(result).toEqual({
      ok: true,
      source: { kind: "web_page", ref: "https://example.com/page" },
    });
  });

  test("bare host keeps trailing slash", () => {
    const result = parseSource("example.com");
    expect(result.ok && result.source.ref).toBe("https://example.com/");
  });

  test("image extension wins over web page", () => {
    const result = parseSource("https://example.com/figures/diagram.PNG");
    expect(result.ok && result.source.kind).toBe("image");
  });

  test("path without an extension is a web page", () => {
    const result = parseSource("https://example.com/a.b/c");
    expect(result.ok && result.source.kind).toBe("web_page");
  });
});

describe("parseSource — YouTube", () => {
  test("watch url yields the bare video id", () => {
    const result = parseSource("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(result).toEqual({
      ok: true,
      source: { kind: "youtube_video", ref: "dQw4w9WgXcQ" },
    });
  });

  test("video wins when a playlist parameter is also present", () => {
    const result = parseSource("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123");
    expect(result.ok && result.source.kind).toBe("youtube_video");
  });

  test("youtu.be short link", () => {
    const result = parseSource("https://youtu.be/dQw4w9WgXcQ");
    expect(result.ok && result.source.ref).toBe("dQw4w9WgXcQ");
  });

  test("bad short id is unrecognized", () => {
    const result = parseSource("https://youtu.be/short");
    expect(!result.ok && result.error.code).toBe("unrecognized");
  });

  test.each(["shorts", "embed"])("/%s/<id> yields a video", (style) => {
    const result = parseSource(`https://www.youtube.com/${style}/dQw4w9WgXcQ`);
    expect(result.ok && result.source.kind).toBe("youtube_video");
  });

  test("playlist url yields the list id", () => {
    const result = parseSource("https://www.youtube.com/playlist?list=PL123456");
    expect(result.ok && result.source.ref).toBe("PL123456");
  });

  test.each([
    "https://www.youtube.com/channel/UC123",
    "https://www.youtube.com/c/SomeChannel",
    "https://www.youtube.com/user/SomeUser",
    "https://www.youtube.com/@somehandle",
  ])("channel form is rejected: %s", (input) => {
    const result = parseSource(input);
    expect(!result.ok && result.error.code).toBe("youtube_channel_unsupported");
  });

  test("watch without a valid id is unrecognized", () => {
    const result = parseSource("https://www.youtube.com/watch?v=bad");
    expect(!result.ok && result.error.code).toBe("unrecognized");
  });

  test("wrong protocol is unsupported with the scheme as context", () => {
    const result = parseSource("ftp://youtube.com/watch?v=dQw4w9WgXcQ");
    expect(!result.ok && result.error.code).toBe("unsupported_host");
    if (!result.ok) expect(result.error.context).toBe("ftp");
  });
});

describe("parseSource — totality", () => {
  test("never throws and always lands in a known branch", () => {
    const inputs = [
      "",
      " ",
      "a",
      "a.b",
      ".com",
      "e.com",
      "https://e.com",
      "http://e.com/x.PNG",
      "https://youtu.be/",
      "https://youtube.com",
      "mailto:a@b.c",
      "file:///etc/passwd",
      "https://例え.jp/ページ",
      "🙂🙂🙂",
      "https://example.com/%E2%9C%93?x=%",
    ];
    for (const input of inputs) {
      const result = parseSource(input);
      if (result.ok) {
        expect(SOURCE_KINDS).toContain(result.source.kind);
        expect(result.source.ref.length).toBeGreaterThan(0);
      } else {
        expect(SOURCE_PARSE_ERRORS).toContain(result.error.code);
      }
    }
  });
});
