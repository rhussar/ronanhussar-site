import * as THREE from "three";
import type { Vec2 } from "../layout";
import { pathLength } from "./astar";

/**
 * A glide follows an A* path smoothed into a CatmullRomCurve3 with an
 * ease-in-out along its length, while the camera slerps toward the piece.
 * Any input cancels it.
 */

export interface Glide {
  curve: THREE.CatmullRomCurve3;
  duration: number;
  elapsed: number;
  fromQuat: THREE.Quaternion;
  toQuat: THREE.Quaternion;
  /** Final yaw/pitch to hand back to the player state. */
  endYaw: number;
  endPitch: number;
  onDone?: () => void;
}

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function glideDuration(distance: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0.15;
  // 1.0 s for short hops up to 3.0 s across the building.
  return THREE.MathUtils.clamp(0.7 + distance * 0.14, 1.0, 3.0);
}

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");

export function makeGlide(
  path: Vec2[],
  eyeHeight: number,
  fromYaw: number,
  fromPitch: number,
  lookAt: THREE.Vector3,
  reducedMotion: boolean,
  onDone?: () => void,
): Glide {
  const pts = path.map(([x, z]) => new THREE.Vector3(x, eyeHeight, z));
  if (pts.length === 1) pts.push(pts[0]!.clone());
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
  const end = pts[pts.length - 1]!;
  _from.set(0, 0, 0);
  _to.copy(lookAt).sub(end);
  const endYaw = Math.atan2(-_to.x, -_to.z);
  const horiz = Math.hypot(_to.x, _to.z);
  const endPitch = Math.atan2(_to.y, horiz);
  _euler.set(fromPitch, fromYaw, 0);
  const fromQuat = new THREE.Quaternion().setFromEuler(_euler);
  _euler.set(endPitch, endYaw, 0);
  const toQuat = new THREE.Quaternion().setFromEuler(_euler);
  return {
    curve,
    duration: glideDuration(pathLength(path), reducedMotion),
    elapsed: 0,
    fromQuat,
    toQuat,
    endYaw,
    endPitch,
    onDone,
  };
}

const _pos = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Advance the glide; writes position and orientation into the camera. Returns true when finished. */
export function stepGlide(g: Glide, dt: number, camera: THREE.Camera): boolean {
  g.elapsed += dt;
  const t = Math.min(1, g.elapsed / g.duration);
  const e = easeInOut(t);
  g.curve.getPointAt(e, _pos);
  camera.position.copy(_pos);
  _q.copy(g.fromQuat).slerp(g.toQuat, e);
  camera.quaternion.copy(_q);
  return t >= 1;
}
