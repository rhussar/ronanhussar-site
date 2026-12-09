import { expect, test } from "@playwright/test";

/**
 * Visual snapshots at each camera bookmark and tier. Mac only (Chrome with
 * ANGLE on Metal). Baselines are committed; run `npm run test:visual
 * -- --update-snapshots` after an intentional look change.
 */
const bookmarks = ["arrival", "door", "portico", "courtyard", "living", "reading", "athletics", "screening", "workshop", "deck"];
const tiers = ["low", "medium", "high"];

for (const tier of tiers) {
  for (const cam of bookmarks) {
    test(`${tier} · ${cam}`, async ({ page }) => {
      await page.goto(`/?test=1&tier=${tier}&cam=${cam}&t=1000`);
      await page.waitForFunction(() => "__rh" in window, null, { timeout: 90_000 });
      await page.evaluate(() => {
        const rh = (window as unknown as { __rh: { step(ms: number): void } }).__rh;
        for (let i = 0; i < 5; i++) rh.step(16);
      });
      await expect(page.locator("canvas.stage-canvas")).toHaveScreenshot(`${tier}-${cam}.png`);
    });
  }
}
