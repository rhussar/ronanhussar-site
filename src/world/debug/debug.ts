import GUI from "lil-gui";
import Stats from "stats-gl";
import type * as THREE from "three";
import { look, serialiseLook } from "../look";
import type { Tier } from "@/lib/tier";

/**
 * `?debug` loads this chunk. It works on a phone too. A lil-gui panel bound
 * to `look.ts` (with "Copy look"), stats-gl (FPS, CPU/GPU where timer queries
 * exist), renderer.info counts and a texture-memory estimate.
 */

export interface DebugHost {
  renderer: THREE.WebGLRenderer;
  applyLook(): void;
  setTier(t: Tier): void;
  tier: () => Tier;
  textureMB: () => number;
  bookmarks: Record<string, () => void>;
}

export interface Debug {
  begin(): void;
  end(): void;
  update(): void;
  dispose(): void;
}

export async function buildDebug(host: DebugHost): Promise<Debug> {
  const stats = new Stats({ trackGPU: true, trackCPT: false, trackHz: true, logsPerSecond: 4, horizontal: false, minimal: false });
  await stats.init(host.renderer);
  document.body.appendChild(stats.dom);
  stats.dom.style.zIndex = "60";

  const gui = new GUI({ title: "Look", width: 300 });
  gui.domElement.style.zIndex = "60";
  const sky = gui.addFolder("Sky");
  sky.add(look.sky, "sunElevation", 0, 30, 0.1).onChange(host.applyLook);
  sky.add(look.sky, "sunAzimuth", 180, 360, 1).onChange(host.applyLook);
  sky.add(look.sky, "lightElevation", 2, 45, 0.5).onChange(host.applyLook);
  sky.addColor(look.sky, "lightColor").onChange(host.applyLook);
  sky.add(look.sky, "lightIntensity", 0, 6, 0.05).onChange(host.applyLook);
  sky.add(look.sky, "shadowIntensity", 0, 1, 0.01).onChange(host.applyLook);
  sky.addColor(look.sky, "hemiSky").onChange(host.applyLook);
  sky.addColor(look.sky, "hemiGround").onChange(host.applyLook);
  sky.add(look.sky, "hemiIntensity", 0, 2, 0.01).onChange(host.applyLook);
  sky.addColor(look.sky, "zenith").onChange(host.applyLook);
  sky.addColor(look.sky, "horizon").onChange(host.applyLook);
  sky.addColor(look.sky, "horizonAway").onChange(host.applyLook);
  sky.addColor(look.sky, "sunGlow").onChange(host.applyLook);
  sky.add(look.sky, "sunDiscSize", 0.005, 0.08, 0.001).onChange(host.applyLook);
  sky.add(look.sky, "haze", 0, 1, 0.01).onChange(host.applyLook);
  const fog = gui.addFolder("Fog");
  fog.addColor(look.fog, "color").onChange(host.applyLook);
  fog.add(look.fog, "near", 0, 200, 1).onChange(host.applyLook);
  fog.add(look.fog, "far", 50, 600, 1).onChange(host.applyLook);
  const water = gui.addFolder("Water");
  water.addColor(look.water, "deep").onChange(host.applyLook);
  water.addColor(look.water, "shallow").onChange(host.applyLook);
  water.addColor(look.water, "sunColor").onChange(host.applyLook);
  water.add(look.water, "glitter", 0, 2, 0.01).onChange(host.applyLook);
  water.add(look.water, "waveScale", 0.02, 0.5, 0.005).onChange(host.applyLook);
  water.add(look.water, "waveSpeed", 0, 1.5, 0.01).onChange(host.applyLook);
  water.add(look.water, "level", -2, 0.5, 0.01).onChange(host.applyLook);
  const terr = gui.addFolder("Terrain");
  for (const k of ["soil", "soilDark", "rock", "rockDark", "gravel", "chalk", "scrub", "scrubDark", "scrubDry", "dryGrass", "olive", "oliveLight", "bark", "farCoast"] as const) {
    terr.addColor(look.terrain, k).onChange(host.applyLook);
  }
  terr.add(look.terrain, "hillScale", 0.3, 2, 0.05).onChange(host.applyLook);
  terr.add(look.terrain, "treeDensity", 0, 1, 0.05).onChange(host.applyLook);
  terr.add(look.terrain, "sway", 0, 0.2, 0.005).onChange(host.applyLook);
  const inter = gui.addFolder("Interior");
  inter.add(look.interior, "ambient", 0, 1, 0.01).onChange(host.applyLook);
  inter.addColor(look.interior, "lightColor").onChange(host.applyLook);
  inter.add(look.interior, "lightIntensity", 0, 80, 1).onChange(host.applyLook);
  inter.add(look.interior, "lightDecay", 0, 2.5, 0.05).onChange(host.applyLook);
  inter.addColor(look.interior, "fixtureColor").onChange(host.applyLook);
  const mats = gui.addFolder("Materials");
  for (const k of ["plaster", "slab", "stone", "stoneLight", "stoneDark", "mortar", "concrete", "charcoal", "oak", "timber", "reed", "aegean", "frame", "mat", "glassTint"] as const) {
    mats.addColor(look.materials, k).onChange(host.applyLook);
  }
  mats.add(look.materials, "glassOpacity", 0, 1, 0.01).onChange(host.applyLook);
  mats.add(look.materials, "roughness", 0, 1, 0.01).onChange(host.applyLook);
  const exp = gui.addFolder("Exposure");
  exp.add(look.exposure, "base", 0.2, 2.5, 0.01).onChange(host.applyLook);
  exp.add(look.exposure, "lambda", 1, 20, 0.5);
  const tier = { tier: host.tier() };
  gui.add(tier, "tier", ["low", "medium", "high"]).name("Tier override").onChange((t: Tier) => host.setTier(t));
  const cams = gui.addFolder("Camera bookmarks");
  for (const [name, fn] of Object.entries(host.bookmarks)) cams.add({ [name]: fn }, name);
  const info = { calls: 0, triangles: 0, textures: 0, textureMB: 0 };
  const infoF = gui.addFolder("renderer.info");
  const ctrls = [
    infoF.add(info, "calls").disable(),
    infoF.add(info, "triangles").disable(),
    infoF.add(info, "textures").disable(),
    infoF.add(info, "textureMB").disable(),
  ];
  gui.add(
    {
      copy: async () => {
        const text = serialiseLook(look);
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          window.prompt("Copy look.ts", text);
        }
      },
    },
    "copy",
  ).name("Copy look");

  let frame = 0;
  return {
    begin() {
      stats.begin();
    },
    end() {
      stats.end();
    },
    update() {
      stats.update();
      if (++frame % 30 === 0) {
        const r = host.renderer.info;
        info.calls = r.render.calls;
        info.triangles = r.render.triangles;
        info.textures = r.memory.textures;
        info.textureMB = Math.round(host.textureMB() * 10) / 10;
        for (const c of ctrls) c.updateDisplay();
      }
    },
    dispose() {
      gui.destroy();
      stats.dom.remove();
    },
  };
}
