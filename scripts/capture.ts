/**
 * npm run capture
 *
 * Renders the arrival view with a GPU-backed Chrome (ANGLE on Metal) through
 * Playwright and writes the poster as AVIF and WebP at 640–2560 px plus the
 * 1200 px link-preview JPEG to public/poster/. Re-run whenever the look
 * changes; the output is committed. Needs `npm run dev` (or BASE_URL).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = join(process.cwd(), "public/poster");
const SIZES = [640, 1280, 1920, 2560];

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
  });
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/?test=1&tier=high&capture=1&cam=arrival&t=1000`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => !!(window as unknown as { __rh?: unknown }).__rh, null, { timeout: 60_000 });
  // Let the shadow map and the first frames settle.
  await page.evaluate(() => {
    const rh = (window as unknown as { __rh: { step(ms: number): void } }).__rh;
    for (let i = 0; i < 10; i++) rh.step(16);
  });
  const png = await page.locator("canvas.stage-canvas").screenshot({ type: "png" });
  await browser.close();
  const base = sharp(png);
  for (const w of SIZES) {
    await base.clone().resize(w).avif({ quality: 60 }).toFile(join(OUT, `arrival-${w}.avif`));
    await base.clone().resize(w).webp({ quality: 82 }).toFile(join(OUT, `arrival-${w}.webp`));
  }
  await base.clone().resize(1200, 630, { fit: "cover" }).jpeg({ quality: 84, mozjpeg: true }).toFile(join(OUT, "preview.jpg"));
  await writeFile(join(OUT, "poster.json"), `${JSON.stringify({ sizes: SIZES, formats: ["avif", "webp"], capturedAt: new Date().toISOString() }, null, 2)}\n`);
  console.log(`Wrote ${SIZES.length * 2 + 1} files to public/poster/`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
