import * as THREE from "three";
import type { Slot } from "../layout";

/**
 * The big screen's player: a YouTube embed laid on the screen's own plane.
 * The WebGL canvas cannot show a live iframe, so a layer over the canvas
 * carries one, transformed by the same camera every frame, so it sits on
 * the wall and moves with the room. It exists only while a video is
 * playing; the rest of the time the layer is empty and costs nothing.
 *
 * This is three's CSS3DRenderer math with one change: the renderer nests a
 * camera element (placed at the eye) round the object, and Chromium cannot
 * hit-test through that, so taps never reached the embed. Here the whole
 * chain, perspective → camera → object, is one `transform` on the iframe
 * itself, which is hit-tested like any transformed element.
 *
 * The layer sits above the canvas and passes pointer events through except
 * on the iframe itself, so the visitor can still drag to look and tap the
 * floor; taps on the picture reach YouTube's own controls. The embed is
 * loaded with the IFrame API on, so the remote can play, pause and hear
 * when a video ends (postMessage both ways; no script from YouTube).
 */

/** YouTube's player states, as the IFrame API numbers them. */
export type PlayerState = "unstarted" | "ended" | "playing" | "paused" | "buffering" | "cued";
const STATES: Record<number, PlayerState> = { [-1]: "unstarted", 0: "ended", 1: "playing", 2: "paused", 3: "buffering", 5: "cued" };
const EMBED_ORIGIN = "https://www.youtube-nocookie.com";

export interface Player {
  /** Start `videoId` or stop with null. */
  set(videoId: string | null): void;
  playing(): string | null;
  /** An IFrame API call on the running embed: "playVideo", "pauseVideo". */
  command(func: "playVideo" | "pauseVideo"): void;
  resize(w: number, h: number): void;
  render(camera: THREE.Camera): void;
  dispose(): void;
}

/** Pixels per metre of screen: the iframe is laid out at this size, then scaled onto the wall. */
const PX_PER_M = 200;

const eps = (v: number) => (Math.abs(v) < 1e-10 ? 0 : v);
/** The camera's inverse world matrix as CSS: three's Y-up flipped to CSS's Y-down (row 2 negated). */
function cameraCSS(m: THREE.Matrix4) {
  const e = m.elements;
  return `matrix3d(${eps(e[0]!)},${eps(-e[1]!)},${eps(e[2]!)},${eps(e[3]!)},${eps(e[4]!)},${eps(-e[5]!)},${eps(e[6]!)},${eps(e[7]!)},${eps(e[8]!)},${eps(-e[9]!)},${eps(e[10]!)},${eps(e[11]!)},${eps(e[12]!)},${eps(-e[13]!)},${eps(e[14]!)},${eps(e[15]!)})`;
}
/** An object's world matrix as CSS (column 2 negated, the same flip from the other side). */
function objectCSS(m: THREE.Matrix4) {
  const e = m.elements;
  return `matrix3d(${eps(e[0]!)},${eps(e[1]!)},${eps(e[2]!)},${eps(e[3]!)},${eps(-e[4]!)},${eps(-e[5]!)},${eps(-e[6]!)},${eps(-e[7]!)},${eps(e[8]!)},${eps(e[9]!)},${eps(e[10]!)},${eps(e[11]!)},${eps(e[12]!)},${eps(e[13]!)},${eps(e[14]!)},${eps(e[15]!)})`;
}

export function buildPlayer(host: HTMLElement, slot: Slot, onState: (state: PlayerState) => void, onClose: () => void, inset = 0.1): Player {
  const el = document.createElement("div");
  el.className = "stage-player";
  el.setAttribute("aria-hidden", "true");
  host.appendChild(el);
  const w = slot.size[0] - inset, h = slot.size[1] - inset;
  let iframe: HTMLIFrameElement | null = null;
  // Our own chrome over the picture, on the same transform: a close button
  // where YouTube's fullscreen button would be (fullscreen is off; the
  // screen is a wall, not the page, so the way out is back to the channel).
  let chrome: HTMLDivElement | null = null;
  let current: string | null = null;
  let halfW = 0, halfH = 0;
  let lastStyle = "";
  // The screen's plane in the world, as a CSS matrix, fixed for the life of the player.
  const object = new THREE.Object3D();
  object.position.set(slot.at[0], slot.at[1], slot.at[2]);
  object.rotation.y = THREE.MathUtils.degToRad(slot.yaw);
  // A hair in front of the picture plane (frame depth 0.03 + picture 0.002).
  object.translateZ(0.036);
  object.scale.setScalar(1 / PX_PER_M);
  object.updateMatrixWorld(true);
  const objectStyle = objectCSS(object.matrixWorld);

  const post = (msg: Record<string, unknown>) => iframe?.contentWindow?.postMessage(JSON.stringify(msg), EMBED_ORIGIN);
  const onMessage = (e: MessageEvent) => {
    if (e.origin !== EMBED_ORIGIN || !iframe || e.source !== iframe.contentWindow || typeof e.data !== "string") return;
    try {
      const data = JSON.parse(e.data) as { event?: string; info?: { playerState?: number } };
      if (data.event === "onReady") post({ event: "listening", id: 1, channel: "widget" });
      const s = data.info?.playerState;
      if (data.event === "infoDelivery" && typeof s === "number" && STATES[s]) onState(STATES[s]);
    } catch {
      /* not ours */
    }
  };
  window.addEventListener("message", onMessage);

  return {
    set(videoId) {
      if (videoId === current) return;
      iframe?.remove();
      chrome?.remove();
      iframe = null;
      chrome = null;
      lastStyle = "";
      current = videoId;
      if (!videoId) return;
      iframe = document.createElement("iframe");
      iframe.width = String(Math.round(w * PX_PER_M));
      iframe.height = String(Math.round(h * PX_PER_M));
      const origin = encodeURIComponent(window.location.origin);
      iframe.src = `${EMBED_ORIGIN}/embed/${videoId}?autoplay=1&rel=0&fs=0&enablejsapi=1&origin=${origin}`;
      iframe.title = "Screening room";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = false;
      // The embed answers with onReady once the API is up; ask to listen then, and once now in case it beat us.
      iframe.addEventListener("load", () => post({ event: "listening", id: 1, channel: "widget" }));
      el.appendChild(iframe);
      chrome = document.createElement("div");
      chrome.className = "chrome";
      chrome.style.width = iframe.width + "px";
      chrome.style.height = iframe.height + "px";
      const close = document.createElement("button");
      close.type = "button";
      close.className = "close";
      close.setAttribute("aria-label", "Close the video");
      close.textContent = "×";
      close.addEventListener("click", onClose);
      chrome.appendChild(close);
      el.appendChild(chrome);
    },
    playing: () => current,
    command(func) {
      post({ event: "command", func, args: [] });
    },
    resize(w, h) {
      halfW = w / 2;
      halfH = h / 2;
      lastStyle = "";
    },
    render(camera) {
      if (!iframe || !(camera instanceof THREE.PerspectiveCamera)) return;
      const fov = camera.projectionMatrix.elements[5]! * halfH;
      // The renderer's camera element pivots about the viewport's centre; with
      // the origin at the corner that pivot is written out as the leading translate.
      const style = `translate(${halfW}px,${halfH}px) perspective(${fov}px) translateZ(${fov}px) ${cameraCSS(camera.matrixWorldInverse)} ${objectStyle} translate(-50%,-50%)`;
      if (style === lastStyle) return;
      lastStyle = style;
      iframe.style.transform = style;
      if (chrome) chrome.style.transform = style;
    },
    dispose() {
      this.set(null);
      window.removeEventListener("message", onMessage);
      el.remove();
    },
  };
}
