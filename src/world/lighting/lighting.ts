import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { look } from "../look";
import { rooms } from "../layout";
import { sunDirection } from "../sky/sky";

/**
 * One shadow-casting directional light at 11° (the visible disc sits lower,
 * at 4.5°, but shadows from there would be a smear), a hemisphere light for
 * the ambient, and warm interior lights in the living room for "closing time".
 * The shadow map is computed once; the scene is static.
 *
 * Because the engine runs with `renderer.shadowMap.autoUpdate = false`, three
 * skips the whole shadow pass unless `renderer.shadowMap.needsUpdate` is true —
 * `light.shadow.needsUpdate` alone is never read. Anything that invalidates
 * the map (a tier or governor change disposes it) must therefore go through
 * `refreshShadows()`, which raises both flags. Miss it and the light is left
 * with no shadow map at all, which drops every lit draw call: the pavilion and
 * the shore vanish and only the unlit sky and water shaders are left.
 */

export interface Lighting {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  hallLights: THREE.PointLight[];
  /** Force one shadow-map refresh next frame (after loads, or a look change). */
  refreshShadows(): void;
  setClosing(t: number): void;
  applyLook(): void;
}

/** Just the part of the renderer this module touches, so tests need no GL. */
export interface ShadowHost {
  shadowMap: { needsUpdate: boolean };
}

export function buildLighting(renderer: ShadowHost, shadowMapSize: number): Lighting {
  const group = new THREE.Group();
  group.name = "lighting";

  const sun = new THREE.DirectionalLight(look.sky.lightColor, look.sky.lightIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sun.shadow.bias = -0.0006;
  sun.shadow.intensity = look.sky.shadowIntensity;
  sun.shadow.normalBias = 0.03;
  const cam = sun.shadow.camera;
  cam.left = -45;
  cam.right = 45;
  cam.top = 45;
  cam.bottom = -45;
  cam.near = 1;
  cam.far = 220;
  sun.target.position.set(0, 0, 0);
  group.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(look.sky.hemiSky, look.sky.hemiGround, look.sky.hemiIntensity);
  group.add(hemi);

  // Closing-time lights in the living room (off until the last discovery).
  const hallLights: THREE.PointLight[] = [];
  for (const z of [-4, 0, 4]) {
    const l = new THREE.PointLight(look.interior.lightColor, 0, 14, 1.6);
    l.position.set(-9.75, 4.4, z);
    l.castShadow = false;
    group.add(l);
    hallLights.push(l);
  }

  // One warm light per room, just under the ceiling, plus a merged mesh of
  // emissive fixtures so the light has a visible source: a slim strip in the
  // tall white rooms, a pendant on a cord under a beamed ceiling.
  const roomLights: THREE.PointLight[] = [];
  const strips: THREE.BufferGeometry[] = [];
  const cords: THREE.BufferGeometry[] = [];
  for (const r of rooms) {
    if (!r.indoor) continue;
    const [x0, z0, x1, z1] = r.bounds;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const w = x1 - x0, d = z1 - z0;
    const tall = r.id === "living";
    // Long rooms get two lights along their length.
    const along: Array<[number, number]> = d > w * 1.6
      ? [[cx, cz - d / 4], [cx, cz + d / 4]]
      : w > d * 1.6
        ? [[cx - w / 4, cz], [cx + w / 4, cz]]
        : [[cx, cz]];
    const beamed = r.ceilingStyle === "beams";
    // Pendants hang about a metre; the strip sits just under the ceiling.
    const ly = beamed ? r.ceiling - 1.0 : r.ceiling - 0.5;
    for (const [lx, lz] of along) {
      const scale = (tall ? 1.6 : 1) * (r.lightScale ?? 1);
      const l = new THREE.PointLight(look.interior.lightColor, look.interior.lightIntensity * scale, Math.max(w, d) * 1.1, look.interior.lightDecay);
      l.position.set(lx, ly, lz);
      l.userData.scale = scale;
      l.castShadow = false;
      group.add(l);
      roomLights.push(l);
      if (beamed) {
        // A conical shade, open below, on a dark cord from the ceiling.
        const shade = new THREE.CylinderGeometry(0.06, 0.22, 0.2, 16, 1, true);
        shade.translate(lx, ly + 0.1, lz);
        strips.push(shade);
        const cord = new THREE.CylinderGeometry(0.008, 0.008, r.ceiling - ly - 0.2, 6, 1);
        cord.translate(lx, (r.ceiling + ly + 0.2) / 2, lz);
        cords.push(cord);
      }
    }
    if (beamed) continue;
    // Fixture: a slim strip along the room's long axis.
    const len = Math.max(w, d) * 0.6;
    const g = d >= w ? new THREE.BoxGeometry(0.12, 0.05, len) : new THREE.BoxGeometry(len, 0.05, 0.12);
    g.translate(cx, r.ceiling - 0.06, cz);
    strips.push(g);
  }
  const fixtureMat = new THREE.MeshBasicMaterial({ color: look.interior.fixtureColor, side: THREE.DoubleSide });
  const fixtures = new THREE.Mesh(mergeGeometries(strips, false)!, fixtureMat);
  fixtures.name = "fixtures";
  group.add(fixtures);
  if (cords.length) {
    const cordMesh = new THREE.Mesh(mergeGeometries(cords, false)!, new THREE.MeshBasicMaterial({ color: "#2a2623" }));
    cordMesh.name = "cords";
    group.add(cordMesh);
  }

  const dir = new THREE.Vector3();
  const place = () => {
    sunDirection(look.sky.lightElevation, look.sky.sunAzimuth, dir);
    sun.position.copy(dir).multiplyScalar(120);
    sun.color.set(look.sky.lightColor);
    sun.intensity = look.sky.lightIntensity;
    sun.shadow.intensity = look.sky.shadowIntensity;
    hemi.color.set(look.sky.hemiSky);
    hemi.groundColor.set(look.sky.hemiGround);
    hemi.intensity = look.sky.hemiIntensity;
    for (const l of roomLights) {
      l.color.set(look.interior.lightColor);
      l.intensity = look.interior.lightIntensity * (l.userData.scale as number);
      l.decay = look.interior.lightDecay;
    }
    for (const l of hallLights) l.color.set(look.interior.lightColor);
    fixtureMat.color.set(look.interior.fixtureColor);
  };
  place();

  return {
    group,
    sun,
    hemi,
    hallLights,
    refreshShadows() {
      sun.shadow.needsUpdate = true;
      // The renderer-level flag is the one three actually checks while
      // `shadowMap.autoUpdate` is off; three clears both after the pass.
      renderer.shadowMap.needsUpdate = true;
    },
    setClosing(t) {
      for (const l of hallLights) l.intensity = 40 * t * look.closing.hallBoost;
    },
    applyLook() {
      place();
      sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
    },
  };
}
