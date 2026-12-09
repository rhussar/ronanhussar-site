import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

/**
 * JavaScript the HTML for `/` loads, gzipped (production builds only; dev
 * bundles are unminified). Counted from the script tags rather than the
 * network log, so the engine chunk and anything else fetched lazily after
 * load — budgeted separately — can't make the number depend on timing.
 * `nomodule` polyfills are skipped: no browser that runs the page fetches them.
 */
test("JS for / stays under 140 KB compressed", async ({ request }) => {
  test.skip(!process.env.CI, "only meaningful against a production build");
  const html = await (await request.get("/")).text();
  const srcs = [...new Set([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((tag) => !/\bnomodule\b/i.test(tag)).map((tag) => /\bsrc="([^"]+)"/.exec(tag)?.[1]).filter((s): s is string => !!s))];
  expect(srcs.length).toBeGreaterThan(0);
  let bytes = 0;
  for (const src of srcs) {
    const res = await request.get(src, { headers: { "accept-encoding": "identity" } });
    expect(res.ok(), src).toBe(true);
    bytes += gzipSync(await res.body()).length;
  }
  expect(bytes).toBeLessThanOrEqual(140 * 1024);
});
