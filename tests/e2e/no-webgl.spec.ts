import { expect, test } from "@playwright/test";

/** Chromium launched with --disable-3d-apis: the entrance must be complete and the engine never requested. */
test("without WebGL the page is complete and the engine chunk is never requested", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-webgl", "no");
  await expect(page.locator("main h1")).toHaveText("Welcome to Ronan’s world");
  await expect(page.locator("#intro h2")).toHaveText("I built this villa to share my life");
  // Nothing to walk here, so the movement hint stays out of the way.
  await expect(page.locator('[data-testid="walk-hint"]')).toBeHidden();
  // The only way in is gone, so its place says so and points at the catalogue.
  await expect(page.locator("#door")).toContainText("can't open the 3D villa");
  await expect(page.locator('#door a[href="/catalogue"]')).toBeVisible();
  await page.waitForTimeout(2500);
  expect(requests.some((u) => /basis_transcoder|\/models\//.test(u))).toBe(false);
  expect(await page.evaluate(() => "__rh" in window)).toBe(false);
  expect(await page.locator("canvas.stage-canvas").evaluate((c) => getComputedStyle(c).display)).toBe("none");
});
