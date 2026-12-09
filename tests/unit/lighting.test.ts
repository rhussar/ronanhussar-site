import { describe, expect, it } from "vitest";
import { buildLighting, type ShadowHost } from "@/world/lighting/lighting";

/**
 * The engine turns `renderer.shadowMap.autoUpdate` off because the scene is
 * static. three then skips the entire shadow pass unless
 * `renderer.shadowMap.needsUpdate` is true — it never reads
 * `light.shadow.needsUpdate` on its own. A tier or governor change disposes the
 * map, so if a refresh only raised the light's flag the map stayed null, every
 * lit draw call was dropped, and the pavilion and the shore disappeared,
 * leaving just the unlit sky and water.
 */
const host = (): ShadowHost => ({ shadowMap: { needsUpdate: false } });

describe("lighting", () => {
  it("refreshShadows raises the renderer flag, not just the light's", () => {
    const renderer = host();
    const lighting = buildLighting(renderer, 1024);
    renderer.shadowMap.needsUpdate = false; // three clears it after the pass
    lighting.sun.shadow.needsUpdate = false;

    lighting.refreshShadows();

    expect(renderer.shadowMap.needsUpdate).toBe(true);
    expect(lighting.sun.shadow.needsUpdate).toBe(true);
  });

  it("applyLook refreshes the shadow map too", () => {
    const renderer = host();
    const lighting = buildLighting(renderer, 1024);
    renderer.shadowMap.needsUpdate = false;

    lighting.applyLook();

    expect(renderer.shadowMap.needsUpdate).toBe(true);
  });

  it("the sun casts shadows at the map size it was built with", () => {
    const lighting = buildLighting(host(), 2048);
    expect(lighting.sun.castShadow).toBe(true);
    expect(lighting.sun.shadow.mapSize.x).toBe(2048);
  });
});
