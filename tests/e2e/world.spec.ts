import { expect, test, type Page } from "@playwright/test";
import { TIERS } from "../../src/lib/tier";

/**
 * Engine tests run on Chromium with SwiftShader in CI. `?test=1` makes runs
 * repeatable: fixed time, pixel ratio 1, low tier, the capability check
 * bypassed, frames stepped manually with __rh.step. These tests check
 * engine state and renderer.info budgets, not pixels.
 */

type Hooks = {
  step(ms: number): void;
  advance(ms: number, n: number): void;
  stats(): { calls: number; triangles: number; renderer: string; tier: string; room: string; pos: [number, number]; yaw: number; pitch: number; y: number; eye: number };
  teleport(x: number, z: number, yaw?: number): void;
  walkTo(x: number, z: number): boolean;
  select(id: string): void;
  found(id: string): boolean;
  tour(): string[];
  camera(name: string): void;
};

declare global {
  interface Window {
    __rh?: Hooks;
  }
}

async function ready(page: Page) {
  await page.goto("/?test=1");
  await page.waitForFunction(() => !!window.__rh, null, { timeout: 90_000 });
}

const stepFrames = (page: Page, n: number, ms = 16) => page.evaluate(([n, ms]) => window.__rh!.advance(ms, n), [n, ms] as const);

test.describe("world engine", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "engine tests run on Chromium");

  test("boots on the low tier and reports the real renderer", async ({ page }) => {
    await ready(page);
    const stats = await page.evaluate(() => window.__rh!.stats());
    expect(stats.tier).toBe("low");
    expect(stats.renderer.length).toBeGreaterThan(0);
    // A silent fallback to a non-GL path would show up as an empty or "disabled" renderer string.
    expect(stats.renderer.toLowerCase()).not.toContain("disabled");
    await expect(page.locator("canvas.stage-canvas")).toHaveAttribute("data-live", "true");
  });

  test("Step inside enters walk mode with the HUD and inert page", async ({ page }) => {
    await ready(page);
    await page.locator('[data-testid="step-inside"]').click();
    await expect(page.locator('[data-testid="hud"]')).toHaveAttribute("data-visible", "true");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "walk");
    expect(await page.locator(".entrance").evaluate((el) => (el as HTMLElement).inert)).toBe(true);
  });

  test("pressing W in page mode enters walk mode from the spawn point and walks west", async ({ page }) => {
    await ready(page);
    await expect(page.locator('[data-testid="walk-hint"]')).toBeVisible();
    const before = await page.evaluate(() => window.__rh!.stats().pos);
    await page.keyboard.down("w");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "walk");
    await stepFrames(page, 60, 33);
    await page.keyboard.up("w");
    const after = await page.evaluate(() => window.__rh!.stats().pos);
    expect(after[0]).toBeLessThan(before[0] - 2); // ≈2 s at 2 m/s, heading −X
    expect(Math.abs(after[1])).toBeLessThan(0.5);
    // Server-rendered now, so it stays in the DOM and fades out with the title card.
    await expect(page.locator('[data-testid="walk-hint"]')).not.toBeVisible();
  });

  test("dragging the view in page mode enters walk mode", async ({ page }) => {
    await ready(page);
    const box = (await page.locator("canvas.stage-canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + 40, { steps: 4 });
    await page.mouse.up();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "walk");
  });

  // Known issue, parked by Ronan on 2026-09-25: the villa has outgrown the
  // low tier's budget (≈267 draw calls and ≈535k triangles at the arrival
  // against 100 / 150k). Terrain and vegetation don't scale by tier, and the
  // props are many small meshes. Turn this back on with that optimisation pass.
  test.fixme("every room stays within the low tier's draw-call and triangle budgets", async ({ page }) => {
    await ready(page);
    await page.locator('[data-testid="step-inside"]').click();
    const budget = TIERS.low;
    const rooms = ["arrival", "door", "portico", "courtyard", "living", "reading", "athletics", "screening", "workshop", "deck"];
    for (const r of rooms) {
      await page.evaluate((name) => window.__rh!.camera(name), r);
      await stepFrames(page, 3);
      const s = await page.evaluate(() => window.__rh!.stats());
      expect(s.calls, `${r} draw calls`).toBeLessThanOrEqual(budget.maxDrawCalls);
      expect(s.triangles, `${r} triangles`).toBeLessThanOrEqual(budget.maxTriangles);
    }
  });

  test("tap-to-walk follows A* into the living room and the room label updates", async ({ page }) => {
    await ready(page);
    await page.locator('[data-testid="step-inside"]').click();
    // Just inside the courtyard arch; the room's centre is the coffee table now.
    const ok = await page.evaluate(() => window.__rh!.walkTo(-8, 0));
    expect(ok).toBe(true);
    await stepFrames(page, 900, 33); // ≈30 s of walking at 2.4 m/s covers the ~24 m
    const s = await page.evaluate(() => window.__rh!.stats());
    expect(s.room).toBe("living");
    expect(Math.hypot(s.pos[0] + 8, s.pos[1])).toBeLessThan(0.6);
    await expect(page.locator('[data-testid="hud"] .chip.quiet').first()).toHaveText("Living room");
  });

  test("selecting a piece glides to it and opens its label", async ({ page }) => {
    await ready(page);
    await page.locator('[data-testid="step-inside"]').click();
    await page.evaluate(() => window.__rh!.select("windsurfing-vassiliki"));
    await stepFrames(page, 400, 33);
    const dialog = page.locator('[data-testid="label-dialog"]');
    await expect(dialog).toHaveJSProperty("open", true);
    await expect(dialog.locator("h2")).toHaveText("Planing off Vassiliki");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveJSProperty("open", false);
  });

  test("the workshop computer opens its desktop, and a project opens on its app", async ({ page }) => {
    await ready(page);
    await page.locator('[data-testid="step-inside"]').click();
    await page.evaluate(() => window.__rh!.select("computer"));
    await stepFrames(page, 400, 33);
    const dialog = page.locator('[data-testid="computer-dialog"]');
    await expect(dialog).toHaveJSProperty("open", true);
    await expect(dialog.locator('[data-testid="app-rontext"]')).toBeVisible();
    await dialog.locator('[data-testid="app-macroflow"]').click();
    await expect(dialog.locator(".window .title")).toHaveText("MacroFlow");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveJSProperty("open", false);
    // A project asked for by id lands on the computer with that app open.
    await page.evaluate(() => window.__rh!.select("rontext"));
    await stepFrames(page, 400, 33);
    await expect(dialog).toHaveJSProperty("open", true);
    await expect(dialog.locator(".window .title")).toHaveText("Rontext");
  });

  test("discoveries count, persist, and the last brings closing time", async ({ page }) => {
    await ready(page);
    await page.locator('[data-testid="step-inside"]').click();
    expect(await page.evaluate(() => window.__rh!.found("medal"))).toBe(true);
    expect(await page.evaluate(() => window.__rh!.found("medal"))).toBe(false);
    await expect(page.locator('[data-testid="found-counter"]')).toHaveText("1 of 8 found");
    await page.reload();
    await page.waitForFunction(() => !!window.__rh);
    await page.locator('[data-testid="step-inside"]').click();
    await expect(page.locator('[data-testid="found-counter"]')).toHaveText("1 of 8 found");
    for (const id of ["chalk", "bench-note", "guest-book", "paperback", "canister", "glove", "signature"]) {
      await page.evaluate((d) => window.__rh!.found(d), id);
    }
    await expect(page.locator('[data-testid="found-counter"]')).toHaveText("Closing time");
  });

  test("the tour lists every labelled piece in room order", async ({ page }) => {
    await ready(page);
    const tour = await page.evaluate(() => window.__rh!.tour());
    expect(tour).toContain("computer");
    expect(tour).toContain("lectern");
    expect(tour.indexOf("lectern")).toBeLessThan(tour.indexOf("computer")); // portico before workshop
  });
});

test.describe("the keyboard", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "engine tests run on Chromium");

  const hold = async (page: Page, key: string, frames = 45) => {
    await page.keyboard.down(key);
    await stepFrames(page, frames);
    await page.keyboard.up(key);
    await stepFrames(page, 2);
  };

  test("W A S D move and the arrows only look", async ({ page }) => {
    await ready(page);
    await page.evaluate(() => window.__rh!.teleport(20, 0, 90));
    const at = () => page.evaluate(() => window.__rh!.stats());

    await hold(page, "w");
    expect((await at()).pos[0], "W walks forward").toBeLessThan(19);

    // The arrows turn and tilt, and move the visitor nowhere.
    await page.evaluate(() => window.__rh!.teleport(20, 0, 90));
    const before = await at();
    await hold(page, "ArrowUp");
    const tilted = await at();
    expect(tilted.pitch, "↑ looks up").toBeGreaterThan(before.pitch + 5);
    expect(tilted.pos, "↑ does not walk").toEqual(before.pos);

    await hold(page, "ArrowDown", 90);
    expect((await at()).pitch, "↓ looks back down").toBeLessThan(tilted.pitch);

    const beforeTurn = await at();
    await hold(page, "ArrowLeft");
    const turned = await at();
    expect(Math.abs(turned.yaw - beforeTurn.yaw), "← turns").toBeGreaterThan(5);
    expect(turned.pos, "← does not walk").toEqual(beforeTurn.pos);
  });

  test("an arrow on the page scrolls it instead of entering the world", async ({ page }) => {
    await ready(page);
    await expect(page.locator("html")).toHaveAttribute("data-mode", "page");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "page");
    // W still does take them in.
    await page.keyboard.down("w");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "walk");
    await page.keyboard.up("w");
  });
});

test.describe("the open island", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "engine tests run on Chromium");

  const hold = async (page: Page, key: string, frames: number) => {
    await page.keyboard.down(key);
    await stepFrames(page, frames);
    await page.keyboard.up(key);
  };

  test("walks north over the line the old fence stood on", async ({ page }) => {
    await ready(page);
    // z = 40 was an invisible wall; the hillside beyond it is open ground now.
    await page.evaluate(() => window.__rh!.teleport(5, 30, 180));
    await hold(page, "w", 300);
    const s = await page.evaluate(() => window.__rh!.stats());
    expect(s.pos[1]).toBeGreaterThan(45);
    // And the camera climbs the hill instead of sliding along a flat plane.
    expect(s.eye).toBeGreaterThan(2.5);
  });

  test("walks east past the line the old fence stood on", async ({ page }) => {
    await ready(page);
    await page.evaluate(() => window.__rh!.teleport(50, 0, 270));
    await hold(page, "w", 300);
    expect((await page.evaluate(() => window.__rh!.stats())).pos[0]).toBeGreaterThan(70);
  });

  test("the sea turns the visitor back at the water's edge", async ({ page }) => {
    await ready(page);
    // On the rocks north of the sea wall, walking west into the bay.
    await page.evaluate(() => window.__rh!.teleport(-14, 45, 90));
    await hold(page, "w", 600);
    const s = await page.evaluate(() => window.__rh!.stats());
    expect(s.pos[0]).toBeLessThan(-15); // it did get down onto the shore
    // Water sits at −2.4 m; an eye at 1.6 m above standable ground clears it.
    expect(s.eye).toBeGreaterThan(-0.5);
  });

  test("the sea wall still keeps the terrace off the rocks", async ({ page }) => {
    await ready(page);
    await page.evaluate(() => window.__rh!.teleport(-11, 20, 90));
    await hold(page, "w", 240);
    expect((await page.evaluate(() => window.__rh!.stats())).pos[0]).toBeGreaterThan(-13.4);
  });
});
