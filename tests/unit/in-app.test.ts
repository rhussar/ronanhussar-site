import { describe, expect, it } from "vitest";
import { appLink, detectPlatform, isInAppBrowser } from "@/lib/in-app-browser";

describe("in-app browser links", () => {
  const ig = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0";
  const wv = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36";
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  it("detects in-app browsers", () => {
    expect(isInAppBrowser(ig)).toBe(true);
    expect(isInAppBrowser(wv)).toBe(true);
    expect(isInAppBrowser(safari)).toBe(false);
  });
  it("upgrades YouTube links per platform, with https fallback", () => {
    expect(detectPlatform(ig)).toBe("ios");
    expect(appLink("https://www.youtube.com/@ronanhussar", "ios")).toBe("vnd.youtube://www.youtube.com/@ronanhussar");
    const a = appLink("https://www.youtube.com/@ronanhussar", "android");
    expect(a.startsWith("intent://www.youtube.com/@ronanhussar#Intent;scheme=https;package=com.google.android.youtube;")).toBe(true);
    expect(a).toContain(encodeURIComponent("https://www.youtube.com/@ronanhussar"));
    expect(appLink("https://www.youtube.com/@ronanhussar", "other")).toBe("https://www.youtube.com/@ronanhussar");
    expect(appLink("https://example.com/x", "android")).toBe("https://example.com/x");
  });
});
