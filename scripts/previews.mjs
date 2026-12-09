/**
 * npm run previews — snapshots the sites that refuse to be framed, for the
 * workshop computer's windows. One entry per work with `preview` in
 * src/content/site.ts; writes public/previews/<id>.webp (1280 px wide).
 * Needs the dev dependencies (Playwright's Chromium, sharp).
 */
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const SITES = [{ id: "quick-add-calendar", url: "https://quickaddcal.com/" }];

await mkdir("public/previews", { recursive: true });
const browser = await chromium.launch();
for (const { id, url } of SITES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForTimeout(1500);
  const png = await page.screenshot();
  await page.close();
  await sharp(png).resize({ width: 1280 }).webp({ quality: 78 }).toFile(`public/previews/${id}.webp`);
  console.log(`wrote public/previews/${id}.webp`);
}
await browser.close();
