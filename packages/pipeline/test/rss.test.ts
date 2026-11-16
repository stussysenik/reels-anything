import { describe, expect, test } from "bun:test";
import { parseFeedXml } from "../src/rss";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Project Gutenberg Recently Posted</title>
    <link>https://www.gutenberg.org/</link>
    <item>
      <title><![CDATA[The Wind &amp; the Sun]]></title>
      <link>/ebooks/12345</link>
      <enclosure url="https://example.org/audio/12345.mp3" type="audio/mpeg" length="1000" />
    </item>
    <item>
      <title>Second &amp; last</title>
      <link>https://example.org/second</link>
      <media:content url="https://example.org/video/second.mp4" type="video/mp4" />
    </item>
    <item>
      <title>Duplicate</title>
      <link>https://example.org/second</link>
    </item>
    <item>
      <title>No link at all</title>
    </item>
  </channel>
</rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>NASA Image of the Day</title>
  <entry>
    <title type="text">Apollo 17 &quot;Blue Marble&quot;</title>
    <link rel="self" href="https://example.org/feed/1"/>
    <link rel="alternate" type="text/html" href="https://example.org/apollo-17"/>
  </entry>
</feed>`;

describe("parseFeedXml", () => {
  test("reads RSS items, CDATA titles, relative links and enclosures", () => {
    const parsed = parseFeedXml(RSS, "https://www.gutenberg.org/cache/epub/feeds/today.rss");

    expect(parsed.title).toBe("Project Gutenberg Recently Posted");
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0]).toEqual({
      title: "The Wind & the Sun",
      link: "https://www.gutenberg.org/ebooks/12345",
      enclosureUrl: "https://example.org/audio/12345.mp3",
      enclosureType: "audio/mpeg",
    });
    expect(parsed.items[1]?.title).toBe("Second & last");
    expect(parsed.items[1]?.enclosureUrl).toBe("https://example.org/video/second.mp4");
  });

  test("Atom prefers the alternate link over self", () => {
    const parsed = parseFeedXml(ATOM, "https://www.nasa.gov/feed/");

    expect(parsed.title).toBe("NASA Image of the Day");
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]?.title).toBe('Apollo 17 "Blue Marble"');
    expect(parsed.items[0]?.link).toBe("https://example.org/apollo-17");
    expect(parsed.items[0]?.enclosureUrl).toBeNull();
  });

  test("an HTML page is not a feed", () => {
    const parsed = parseFeedXml("<!doctype html><html><body><h1>Not a feed</h1></body></html>");
    expect(parsed.items).toHaveLength(0);
    expect(parsed.title).toBeNull();
  });
});
