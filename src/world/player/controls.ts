import type { Segment, Vec2 } from "../layout";
import { moveCircle } from "./collision";

/**
 * Input gathering and the pure player step. The engine owns the DOM
 * listeners; `stepPlayer` is a pure function of (state, input, dt).
 *
 * Feel: intent (keys, taps, wheel) sets a target velocity and a target view
 * direction; the actual velocity and view ease toward them with frame-rate
 * independent damping, so starts, stops, and turns are smooth at 60 or 120 Hz.
 *
 * Desktop: WASD moves, the arrows look (left/right turn, up/down tilt),
 * Q/E turn, Shift walks faster, Space jumps,
 * drag to look, wheel: vertical walks, horizontal turns. Phones: drag to
 * look, tap to walk.
 */

export const SPEED = 6.75;
export const SPEED_FAST = 11.25;
export const SPEED_TAP = 6.75;
export const TURN_SPEED = 2.2; // rad/s for Q/E and ← →
export const TILT_SPEED = 1.8; // rad/s for ↑ ↓; slower, the range is short
export const LOOK_SENS = 0.0034; // rad per px
export const PITCH_LIMIT = Math.PI / 2 - 0.12;
/** Damping rates (per second). Higher = snappier. */
export const ACCEL = 11;
export const DECEL = 12;
export const LOOK_SMOOTH = 22;
export const WHEEL_DECAY = 5;
/**
 * Jump. Gravity is heavier than the world's so the arc is short and snappy;
 * the take-off speed puts the apex at 1.4 m, which clears the 1.1 m terrace
 * walls with room to spare. 0.79 s in the air is about 5 m of ground at a
 * walk, so the far side is always reached before the fall.
 */
export const GRAVITY = 18;
export const JUMP_SPEED = 7.1;

export interface PlayerState {
  pos: Vec2;
  /** Target view (set by input). Radians; yaw 0 = −Z, 90° = −X. */
  yaw: number;
  pitch: number;
  /** Smoothed view the camera actually uses. */
  viewYaw: number;
  viewPitch: number;
  /** Current velocity on the ground plane, m/s. */
  vel: Vec2;
  /** Height of the feet above the ground, m. 0 when standing. */
  y: number;
  /** Vertical velocity, m/s. */
  vy: number;
  /** Forward speed contributed by the wheel, decaying. */
  wheelVel: number;
  /** Tap-to-walk target path (world points) and index into it. */
  path: Vec2[] | null;
  pathIndex: number;
}

export function makePlayer(pos: Vec2, yaw: number, pitch: number): PlayerState {
  return { pos, yaw, pitch, viewYaw: yaw, viewPitch: pitch, vel: [0, 0], y: 0, vy: 0, wheelVel: 0, path: null, pathIndex: 0 };
}

/** Snap the smoothed view and stop dead (teleports, mode changes). */
export function settlePlayer(s: PlayerState) {
  s.viewYaw = s.yaw;
  s.viewPitch = s.pitch;
  s.vel[0] = 0;
  s.vel[1] = 0;
  s.y = 0;
  s.vy = 0;
  s.wheelVel = 0;
}

export interface InputState {
  forward: number; // -1..1
  strafe: number; // -1..1
  turn: number; // -1..1, yaw from Q/E and ← →
  tilt: number; // -1..1, pitch from ↑ ↓
  fast: boolean;
  jump: boolean;
  lookDx: number; // px this frame
  lookDy: number;
  wheelDy: number;
  wheelDx: number;
}

export function makeInput(): InputState {
  return { forward: 0, strafe: 0, turn: 0, tilt: 0, fast: false, jump: false, lookDx: 0, lookDy: 0, wheelDy: 0, wheelDx: 0 };
}

export function resetFrameInput(i: InputState) {
  i.lookDx = 0;
  i.lookDy = 0;
  i.wheelDy = 0;
  i.wheelDx = 0;
}

/** Yaw → forward direction on the ground plane. */
export function forwardOf(yaw: number, out: Vec2): Vec2 {
  out[0] = -Math.sin(yaw);
  out[1] = -Math.cos(yaw);
  return out;
}

/** Frame-rate independent exponential damping. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/** Frame-rate independent angular damping toward `target` (shortest way). */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let d = target - current;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return current + d * (1 - Math.exp(-lambda * dt));
}

const fwd: Vec2 = [0, 0];
const want: Vec2 = [0, 0];
const delta: Vec2 = [0, 0];

/** Pure player step. Returns true when the player moved or looked. */
export function stepPlayer(
  s: PlayerState,
  input: InputState,
  dt: number,
  radius: number,
  segments: Segment[],
  /**
   * Ground the visitor may stand on. Walls are segments; this is the island's
   * own edge — the water, and the limit of the detailed terrain. Omitted, the
   * ground is walkable everywhere.
   */
  canStand?: (x: number, z: number) => boolean,
  /**
   * The top of a low wall or table under (x, z), metres above the ground
   * there, or 0 on open ground. Feet rest on it: a jump that lands on a
   * garden wall stays up there until the visitor steps off.
   */
  surface?: (x: number, z: number) => number,
): boolean {
  let changed = false;

  /* ── Look: input moves the target, the view eases after it ─────────── */
  if (input.lookDx !== 0 || input.lookDy !== 0) {
    s.yaw -= input.lookDx * LOOK_SENS;
    s.pitch -= input.lookDy * LOOK_SENS;
  }
  if (input.turn !== 0) s.yaw -= input.turn * TURN_SPEED * dt;
  if (input.tilt !== 0) s.pitch += input.tilt * TILT_SPEED * dt;
  if (input.wheelDx !== 0) s.yaw -= input.wheelDx * 0.002;
  s.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, s.pitch));
  const prevYaw = s.viewYaw, prevPitch = s.viewPitch;
  s.viewYaw = dampAngle(s.viewYaw, s.yaw, LOOK_SMOOTH, dt);
  s.viewPitch = damp(s.viewPitch, s.pitch, LOOK_SMOOTH, dt);
  if (Math.abs(s.viewYaw - prevYaw) > 1e-5 || Math.abs(s.viewPitch - prevPitch) > 1e-5) changed = true;

  /* ── Vertical: take off, then fall ──────────────────────────────────── */
  // Holding Space hops again the moment the feet touch down, which is kinder
  // than demanding a fresh press for every wall.
  const floor = surface ? surface(s.pos[0], s.pos[1]) : 0;
  const grounded = s.y <= floor && s.vy === 0;
  if (input.jump && grounded) {
    s.vy = JUMP_SPEED;
    s.path = null; // a jump is a decision; drop any tap-to-walk route
  }
  if (s.y > floor || s.vy !== 0) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= floor) {
      s.y = floor;
      s.vy = 0;
    }
    changed = true;
  }
  const airborne = s.y > floor;

  /* ── Intent → target velocity ───────────────────────────────────────── */
  // Wheel gives a forward impulse that decays; keys give a held speed.
  // Capped at a walk: a trackpad flick's momentum sends hundreds of pixels of
  // wheel, which uncapped was a sprint that holding S couldn't brake.
  if (input.wheelDy !== 0) s.wheelVel = Math.max(-SPEED, Math.min(SPEED, s.wheelVel - input.wheelDy * 0.08));
  s.wheelVel = damp(s.wheelVel, 0, WHEEL_DECAY, dt);
  if (Math.abs(s.wheelVel) < 0.01) s.wheelVel = 0;

  const wantsMove = input.forward !== 0 || input.strafe !== 0 || s.wheelVel !== 0;
  if (wantsMove) s.path = null;

  want[0] = 0;
  want[1] = 0;
  let accel = DECEL;
  if (wantsMove) {
    forwardOf(s.viewYaw, fwd);
    const speed = input.fast ? SPEED_FAST : SPEED;
    // Normalise diagonals so strafing + forward isn't faster.
    const mag = Math.hypot(input.forward, input.strafe) || 1;
    const f = (input.forward / mag) * speed + s.wheelVel;
    const r = (input.strafe / mag) * speed;
    // Right vector is forward rotated −90°: (−fz, fx).
    want[0] = fwd[0] * f + -fwd[1] * r;
    want[1] = fwd[1] * f + fwd[0] * r;
    accel = ACCEL;
  } else if (s.path && s.pathIndex < s.path.length) {
    const target = s.path[s.pathIndex]!;
    const dx = target[0] - s.pos[0], dz = target[1] - s.pos[1];
    const dist = Math.hypot(dx, dz);
    const last = s.pathIndex === s.path.length - 1;
    // Accept a waypoint the frame could have stepped over. A fixed 8 cm radius
    // is smaller than one frame's travel at walking speed, and a waypoint that
    // is passed without being reached sends the walk back on itself.
    const reach = Math.max(0.08, Math.hypot(s.vel[0], s.vel[1]) * dt * 0.75);
    if (dist < reach) {
      s.pathIndex++;
      if (s.pathIndex >= s.path.length) s.path = null;
    } else {
      // Ease into the final point; corners keep full speed.
      const speed = last ? Math.min(SPEED_TAP, 0.6 + dist * 2.2) : SPEED_TAP;
      want[0] = (dx / dist) * speed;
      want[1] = (dz / dist) * speed;
      accel = ACCEL;
      // Face the direction of travel, gently, unless the visitor is looking around.
      if (input.lookDx === 0 && input.lookDy === 0) {
        s.yaw = dampAngle(s.yaw, Math.atan2(-dx, -dz), 4, dt);
      }
    }
  }

  /* ── Velocity eases toward intent; collision slides ─────────────────── */
  s.vel[0] = damp(s.vel[0], want[0], accel, dt);
  s.vel[1] = damp(s.vel[1], want[1], accel, dt);
  const sp = Math.hypot(s.vel[0], s.vel[1]);
  if (sp < 0.01 && !wantsMove && !s.path && !airborne) {
    s.vel[0] = 0;
    s.vel[1] = 0;
    return changed;
  }
  delta[0] = s.vel[0] * dt;
  delta[1] = s.vel[1] * dt;
  // Feet above a garden wall pass over it; full-height walls never yield.
  const next = moveCircle(s.pos, delta, radius, segments, s.y);
  // Then the ground itself. Refusing the whole step would stick the visitor
  // to the waterline; trying each axis on its own lets them walk the coast.
  if (canStand && !canStand(next[0], next[1])) {
    if (canStand(next[0], s.pos[1])) next[1] = s.pos[1];
    else if (canStand(s.pos[0], next[1])) next[0] = s.pos[0];
    else {
      next[0] = s.pos[0];
      next[1] = s.pos[1];
    }
  }
  // Whatever the wall took away this frame, take out of the velocity too,
  // so pushing into a wall doesn't wind up a spring.
  const gotX = next[0] - s.pos[0], gotZ = next[1] - s.pos[1];
  if (dt > 0) {
    s.vel[0] = gotX / dt;
    s.vel[1] = gotZ / dt;
  }
  s.pos[0] = next[0];
  s.pos[1] = next[1];
  // Onto a wall top from below its edge (the sea wall from the shore): stand on it.
  if (surface) {
    const here = surface(next[0], next[1]);
    if (s.y < here) {
      s.y = here;
      s.vy = 0;
    }
  }
  return true;
}
