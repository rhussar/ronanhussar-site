import * as THREE from "three";
import { look } from "../look";

/**
 * A gradient sky dome with a sun disc and glow. Custom GLSL, no textures.
 * The sun sits at `look.sky.sunElevation` (4.5°) behind the pavilion, west.
 */

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // push to the far plane
}`;

const frag = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHorizonAway;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform float uDiscSize;
uniform float uHaze;
uniform float uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  float y = clamp(vDir.y, -0.2, 1.0);
  float t = pow(clamp(y, 0.0, 1.0), 0.45);
  // The horizon is golden toward the sun and a pale grey-blue away from it.
  float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
  vec3 horizon = mix(uHorizonAway, uHorizon, pow(sunDot, 1.5) * 0.85 + 0.15);
  vec3 col = mix(horizon, uZenith, t);
  // Warm band low on the horizon, strongest toward the sun.
  float band = exp(-max(y, 0.0) * 9.0) * (0.35 + 0.65 * pow(sunDot, 2.0));
  col = mix(col, uGlow, band * uHaze);
  // Sun disc and glow.
  float disc = smoothstep(cos(uDiscSize * 1.02), cos(uDiscSize * 0.98), sunDot);
  float glow = pow(sunDot, 180.0) * 0.9 + pow(sunDot, 12.0) * 0.25;
  col += uGlow * glow;
  col = mix(col, vec3(1.0, 0.96, 0.85), disc);
  // A few faint stars appear only when looking well above the horizon.
  float stars = step(0.9985, hash(floor(vDir.xz * 900.0 / max(vDir.y, 0.05)))) * smoothstep(0.35, 0.8, y) * 0.5;
  col += stars;
  // Below the horizon, fade to the water colour so the dome never shows black.
  col = mix(col, uHorizon * 0.7, smoothstep(0.0, -0.2, vDir.y));
  gl_FragColor = vec4(col, 1.0);
}`;

export interface Sky {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  sunDir: THREE.Vector3;
  update(dt: number): void;
  applyLook(): void;
}

export function sunDirection(elevationDeg: number, azimuthDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  // Azimuth 0 = +Z (north), 90 = +X (east), 270 = −X (west).
  out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  return out.normalize();
}

export function buildSky(): Sky {
  const sunDir = sunDirection(look.sky.sunElevation, look.sky.sunAzimuth);
  const material = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      uZenith: { value: new THREE.Color(look.sky.zenith) },
      uHorizon: { value: new THREE.Color(look.sky.horizon) },
      uHorizonAway: { value: new THREE.Color(look.sky.horizonAway) },
      uGlow: { value: new THREE.Color(look.sky.sunGlow) },
      uSunDir: { value: sunDir.clone() },
      uDiscSize: { value: look.sky.sunDiscSize },
      uHaze: { value: look.sky.haze },
      uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  mesh.name = "sky";
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.scale.setScalar(900);
  const u = material.uniforms;
  return {
    mesh,
    material,
    sunDir,
    update(dt) {
      (u.uTime!.value as number) += dt;
    },
    applyLook() {
      sunDirection(look.sky.sunElevation, look.sky.sunAzimuth, sunDir);
      (u.uSunDir!.value as THREE.Vector3).copy(sunDir);
      (u.uZenith!.value as THREE.Color).set(look.sky.zenith);
      (u.uHorizon!.value as THREE.Color).set(look.sky.horizon);
      (u.uHorizonAway!.value as THREE.Color).set(look.sky.horizonAway);
      (u.uGlow!.value as THREE.Color).set(look.sky.sunGlow);
      u.uDiscSize!.value = look.sky.sunDiscSize;
      u.uHaze!.value = look.sky.haze;
    },
  };
}
