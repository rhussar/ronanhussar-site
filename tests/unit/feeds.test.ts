import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isShortVideo, parseSubstackFeed, parseYouTubeFeed, substackImageMap } from "@/lib/feeds/parse";
import { latestVideo } from "@/lib/content";

const yt = readFileSync(join(__dirname, "fixtures/youtube.xml"), "utf8");
const ss = readFileSync(join(__dirname, "fixtures/substack.xml"), "utf8");

describe("YouTube feed", () => {
  const items = parseYouTubeFeed(yt);
  it("parses entries newest first with canonical URLs", () => {
    expect(items.map((i) => i.id)).toEqual(["BBBBBBBBBB2", "AAAAAAAAAA1", "CCCCCCCCCC3"]);
    expect(items[1]!.url).toBe("https://www.youtube.com/watch?v=AAAAAAAAAA1");
    expect(items[1]!.thumbnail).toBe("/media/yt/AAAAAAAAAA1");
  });
  it("marks Shorts by URL, title or description", () => {
    expect(items.find((i) => i.id === "BBBBBBBBBB2")!.isShort).toBe(true);
    expect(items.find((i) => i.id === "CCCCCCCCCC3")!.isShort).toBe(true);
    expect(items.find((i) => i.id === "AAAAAAAAAA1")!.isShort).toBe(false);
    expect(isShortVideo({ title: "Shortcuts for the shell", url: "https://www.youtube.com/watch?v=x" })).toBe(false);
  });
  it("the latest video skips Shorts", () => {
    expect(latestVideo({ videos: items, essays: [], fetchedAt: "" })!.id).toBe("AAAAAAAAAA1");
  });
  it("tolerates garbage", () => {
    expect(parseYouTubeFeed("<html>nope</html>")).toEqual([]);
    expect(parseYouTubeFeed("")).toEqual([]);
  });
});

describe("Substack feed", () => {
  const items = parseSubstackFeed(ss);
  it("parses items with slugs, summaries and thumbnails", () => {
    expect(items[0]!.id).toBe("on-finishing");
    expect(items[0]!.summary).toBe("Why the last mile is the honest one & other notes.");
    expect(items[0]!.thumbnail).toBe("/media/essay/on-finishing");
    expect(items[1]!.thumbnail).toBeUndefined();
    expect(items[0]!.url).toContain("/p/on-finishing");
  });
  it("maps slugs to enclosure images", () => {
    expect(substackImageMap(ss)["on-finishing"]).toMatch(/^https:\/\/substackcdn\.com\//);
  });
});
