import * as THREE from "three";
import type { Discovery } from "@/content/types";
import { worldStore, HINT_AFTER_FINDS, HINT_AFTER_MS } from "@/lib/store";
import { look } from "../look";

/**
 * Ten gentle discoveries. Each maps to a prop in `layout.ts`; found ones give
 * a soft glint sprite. A hint appears after 3 finds or 2 minutes; the last
 * brings the hall lights up for "closing time" (a 4 s tween).
 */

export interface Discoveries {
  group: THREE.Group;
  /** Prop id → discovery id. */
  byProp: Map<string, string>;
  /** Called by the engine when a pickable with a propId is tapped or walked onto. */
  found(discoveryId: string): boolean;
  update(dt: number, now: number): void;
  /** 0..1 closing-time progress for lighting. */
  closing: number;
  dispose(): void;
}

function glintTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,240,200,0.95)");
  g.addColorStop(0.35, "rgba(255,220,150,0.5)");
  g.addColorStop(1, "rgba(255,200,120,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildDiscoveries(
  list: Discovery[],
  propObjects: Map<string, THREE.Object3D>,
  reducedMotion: boolean,
): Discoveries {
  const group = new THREE.Group();
  group.name = "discoveries";
  const byProp = new Map<string, string>();
  const sprites = new Map<string, THREE.Sprite>();
  const tex = glintTexture();
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });

  for (const d of list) {
    byProp.set(d.prop, d.id);
    const obj = propObjects.get(d.prop);
    if (!obj) continue;
    const s = new THREE.Sprite(mat.clone());
    s.scale.setScalar(0.35);
    const box = new THREE.Box3().setFromObject(obj);
    const centre = box.getCenter(new THREE.Vector3());
    s.position.set(centre.x, box.max.y + 0.15, centre.z);
    s.visible = false;
    s.name = `glint:${d.id}`;
    group.add(s);
    sprites.set(d.id, s);
  }

  // Clocks come from the engine (`now`), so test mode's fixed time works too.
  let startedAt = -1;
  let closingStart = -1;
  let lastNow = 0;
  const api: Discoveries = {
    group,
    byProp,
    closing: 0,
    found(id) {
      const st = worldStore.getState();
      if (!list.some((d) => d.id === id) || st.found.includes(id)) return false;
      st.markFound(id);
      const s = sprites.get(id);
      if (s) {
        s.visible = true;
        s.userData.t = 0;
      }
      if (worldStore.getState().found.length >= list.length) {
        closingStart = lastNow;
        worldStore.setState({ closingTime: true });
      }
      return true;
    },
    update(dt, now) {
      if (startedAt < 0) startedAt = now;
      lastNow = now;
      const st = worldStore.getState();
      // Glints: found ones pulse softly; unfound ones stay hidden.
      for (const [id, s] of sprites) {
        const isFound = st.found.includes(id);
        s.visible = isFound;
        if (!isFound) continue;
        const t = (s.userData.t = ((s.userData.t as number | undefined) ?? 0) + dt * (reducedMotion ? 0.5 : 1));
        (s.material as THREE.SpriteMaterial).opacity = 0.35 + 0.25 * Math.sin(t * 2.2);
        s.scale.setScalar(0.3 + 0.05 * Math.sin(t * 1.7));
      }
      // Hint timing.
      if (!st.hintVisible && st.found.length < list.length) {
        if (st.found.length >= HINT_AFTER_FINDS || now - startedAt > HINT_AFTER_MS) {
          worldStore.setState({ hintVisible: true });
        }
      }
      // Closing-time tween.
      if (closingStart >= 0) {
        const p = Math.min(1, (now - closingStart) / look.closing.durationMs);
        api.closing = p * p * (3 - 2 * p);
      } else if (st.closingTime) {
        api.closing = 1; // returning visitor who already found everything
      }
    },
    dispose() {
      tex.dispose();
      mat.dispose();
      for (const s of sprites.values()) (s.material as THREE.Material).dispose();
    },
  };
  return api;
}

/** The hint text for the first unfound discovery, in a stable order. */
export function nextHint(list: Discovery[], found: string[]): string | null {
  const d = list.find((x) => !found.includes(x.id));
  return d ? d.hint : null;
}
