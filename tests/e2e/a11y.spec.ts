import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const check = async (page: import("@playwright/test").Page) => {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
};

test.describe("accessibility", () => {
  test("/ has no axe violations", async ({ page }) => {
    await page.goto("/");
    await check(page);
  });
  test("/catalogue has no axe violations", async ({ page }) => {
    await page.goto("/catalogue");
    await check(page);
  });
  test("/w/rontext has no axe violations", async ({ page }) => {
    await page.goto("/w/rontext");
    await check(page);
  });
  test("the help dialog has no axe violations", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "needs the engine");
    await page.goto("/?test=1");
    await page.waitForFunction(() => "__rh" in window, null, { timeout: 90_000 });
    await page.locator('[data-testid="step-inside"]').click();
    await page.getByRole("button", { name: "Help" }).click();
    const dialog = page.locator('[data-testid="label-dialog"]');
    await expect(dialog).toHaveJSProperty("open", true);
    // Let the 240 ms rise-in finish: mid-fade, axe reads the keycaps as grey on grey.
    await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    await check(page);
  });
});
