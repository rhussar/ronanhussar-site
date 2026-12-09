import { expect, test } from "@playwright/test";

test.describe("entrance (server-rendered)", () => {
  test("renders the welcome, the lede, what is inside and the way in", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("main h1")).toHaveText("Welcome to Ronan’s world");
    await expect(page.locator("#intro h2")).toHaveText("I built this villa to share my life");
    // One main, one h1: axe's wcag2a/2aa filter doesn't cover either.
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("#what p")).toContainText("projects, videos, and moments");
    await expect(page.locator("#door")).toBeVisible();
    // The poster is the LCP: a real <img> with dimensions.
    const poster = page.locator(".stage-poster img");
    await expect(poster).toHaveAttribute("width", "2560");
    // Pre-hydration flags are on <html>.
    await expect(page.locator("html")).toHaveAttribute("data-motion", /ok|reduce/);
    await expect(page.locator("html")).toHaveAttribute("data-webgl", /yes|no/);
  });

  test("has JSON-LD Person + WebSite and metadata", async ({ page }) => {
    await page.goto("/");
    const ld = await page.locator('script[type="application/ld+json"]').textContent();
    const graph = JSON.parse(ld!)["@graph"] as Array<{ "@type": string; sameAs?: string[] }>;
    expect(graph.map((n) => n["@type"]).sort()).toEqual(["Person", "WebSite"]);
    expect(graph.find((n) => n["@type"] === "Person")!.sameAs).toHaveLength(6);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https?:\/\/[^/]+\/?$/);
  });

  test("the catalogue and permalinks are real text", async ({ page }) => {
    await page.goto("/catalogue");
    await expect(page.locator("h1")).toHaveText("Catalogue");
    await expect(page.locator(".catalogue a[href='/w/rontext']")).toBeVisible();
    await page.goto("/w/rontext");
    await expect(page.locator("main#work h2")).toHaveText("Rontext");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/w\/rontext\/opengraph-image/);
    const res = await page.request.get("/w/does-not-exist");
    expect(res.status()).toBe(404);
  });

  test("sitemap and robots include the permalinks", async ({ request }) => {
    const sm = await (await request.get("/sitemap.xml")).text();
    expect(sm).toContain("/w/rontext");
    const rb = await (await request.get("/robots.txt")).text();
    expect(rb).toContain("sitemap.xml");
  });

  test("the media route refuses ids that aren't in the feed", async ({ request }) => {
    expect((await request.get("/media/yt/notinfeed1")).status()).toBe(404);
    expect((await request.get("/media/yt/x")).status()).toBe(400);
  });

  test("revalidate needs the bearer secret", async ({ request }) => {
    expect((await request.post("/api/revalidate")).status()).toBe(401);
  });
});
