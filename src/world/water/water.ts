import * as THREE from "three";
import { look } from "../look";

/**
 * The bay: one large plane with a noise-driven normal, fresnel toward the
 * sky colour, and sun glitter along the sun direction. Shader noise only.
 */

const vert = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
precision highp float;
varying vec3 vWorld;
varying vec2 vUv;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uSky;
uniform vec3 uCamera;
uniform float uTime;
uniform float uGlitter;
uniform float uScale;
uniform float uSpeed;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
  vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
  vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0);m=m*m;m=m*m;
  vec3 x=2.0*fract(p*C.www)-1.0;vec3 h=abs(x)-0.5;vec3 ox=floor(x+0.5);vec3 a0=x-ox;
  m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
  vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;return 130.0*dot(m,g);
}

void main() {
  vec2 p = vWorld.xz * uScale;
  float t = uTime * uSpeed;
  float n = snoise(p + vec2(t, t * 0.6)) * 0.6
          + snoise(p * 2.3 - vec2(t * 0.8, t * 0.3)) * 0.3
          + snoise(p * 5.1 + vec2(t * 0.2, -t * 0.9)) * 0.1;
  // Derive a normal from the noise gradient (cheap finite difference).
  float e = 0.15;
  float nx = snoise((p + vec2(e, 0.0)) + vec2(t, t * 0.6)) - n;
  float nz = snoise((p + vec2(0.0, e)) + vec2(t, t * 0.6)) - n;
  vec3 N = normalize(vec3(-nx * 1.6, 1.0, -nz * 1.6));
  vec3 V = normalize(uCamera - vWorld);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float depthMix = smoothstep(-40.0, 8.0, vWorld.x); // shallower toward the shore (east)
  vec3 base = mix(uDeep, uShallow, depthMix * 0.6);
  vec3 col = mix(base, uSky, fres * 0.75);
  // Sun glitter: specular along the half vector with a noisy threshold.
  vec3 H = normalize(V + uSunDir);
  float spec = pow(max(dot(N, H), 0.0), 320.0);
  float sparkle = smoothstep(0.55, 1.0, snoise(vWorld.xz * 3.0 + t * 2.0));
  col += uSunColor * spec * (1.0 + sparkle * 3.0) * uGlitter;
  // Low-angle sun path on the water.
  float path = pow(max(dot(reflect(-V, N), uSunDir), 0.0), 24.0);
  col += uSunColor * path * 0.35 * uGlitter;
  float dist = distance(uCamera, vWorld);
  // Water hazes out sooner than the land: the far bay reads pale, like the references.
  float fog = smoothstep(uFogNear * 0.6, uFogFar * 0.7, dist);
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, 1.0);
}`;

export interface Water {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update(dt: number, camera: THREE.Camera): void;
  applyLook(sunDir: THREE.Vector3): void;
}

export function buildWater(sunDir: THREE.Vector3): Water {
  const material = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      uDeep: { value: new THREE.Color(look.water.deep) },
      uShallow: { value: new THREE.Color(look.water.shallow) },
      uSunColor: { value: new THREE.Color(look.water.sunColor) },
      uSunDir: { value: sunDir.clone() },
      uSky: { value: new THREE.Color(look.sky.horizon) },
      uCamera: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uGlitter: { value: look.water.glitter },
      uScale: { value: look.water.waveScale },
      uSpeed: { value: look.water.waveSpeed },
      uFogColor: { value: new THREE.Color(look.fog.color) },
      uFogNear: { value: look.fog.near },
      uFogFar: { value: look.fog.far },
    },
    fog: false,
  });
  const geo = new THREE.PlaneGeometry(1200, 1200, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = "water";
  mesh.position.set(-300, look.water.level, 0);
  mesh.frustumCulled = false;
  const u = material.uniforms;
  return {
    mesh,
    material,
    update(dt, camera) {
      (u.uTime!.value as number) += dt;
      (u.uCamera!.value as THREE.Vector3).copy(camera.position);
    },
    applyLook(sd) {
      (u.uDeep!.value as THREE.Color).set(look.water.deep);
      (u.uShallow!.value as THREE.Color).set(look.water.shallow);
      (u.uSunColor!.value as THREE.Color).set(look.water.sunColor);
      (u.uSky!.value as THREE.Color).set(look.sky.horizon);
      (u.uSunDir!.value as THREE.Vector3).copy(sd);
      u.uGlitter!.value = look.water.glitter;
      u.uScale!.value = look.water.waveScale;
      u.uSpeed!.value = look.water.waveSpeed;
      (u.uFogColor!.value as THREE.Color).set(look.fog.color);
      u.uFogNear!.value = look.fog.near;
      u.uFogFar!.value = look.fog.far;
      mesh.position.y = look.water.level;
    },
  };
}
