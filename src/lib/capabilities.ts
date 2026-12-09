/**
 * Capability detection in two stages:
 *
 * 1. `FLAGS_SCRIPT` runs inline in <head>, before paint, and sets
 *    data-webgl / data-motion / data-save on <html>. CSS uses those to show
 *    the poster or the canvas host, and to decide whether scrolling is linked
 *    to the camera. No hydration mismatch, no flash. It also turns off scroll
 *    restoration on `/`, where the scroll position is the camera's position
 *    along the arrival path: a reload has to start at the greeting, not
 *    wherever the visitor left the camera. And on `/`, when the world will
 *    load on its own, it sets data-arriving, which holds the page still
 *    until the greeting has handed over to the live view (ArrivalStage
 *    clears it).
 *    This first check only tests API availability: creating a GPU context
 *    before the first paint can delay the greeting on slower phones.
 * 2. `probeWebGL()` runs on the client, after the LCP, and looks at the real
 *    context: performance caveat, texture size, compressed formats, MSAA.
 */

export const FLAGS_SCRIPT = `(function(){var d=document.documentElement;var w=typeof WebGL2RenderingContext==='undefined'?'no':'yes';d.setAttribute('data-webgl',w);var m=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'reduce':'ok';d.setAttribute('data-motion',m);var s=(navigator.connection&&navigator.connection.saveData)?'yes':'no';d.setAttribute('data-save',s);var t=window.matchMedia&&window.matchMedia('(pointer: coarse)').matches?'coarse':'fine';d.setAttribute('data-pointer',t);try{if(location.pathname==='/'&&'scrollRestoration' in history)history.scrollRestoration='manual';}catch(e){}if(location.pathname==='/'&&w==='yes'&&m==='ok'&&s==='no'&&!/[?&]test(=|&|$)/.test(location.search))d.setAttribute('data-arriving','yes');})();`;

export interface Flags {
  webgl: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  coarsePointer: boolean;
}

export function readFlags(): Flags {
  const d = document.documentElement;
  return {
    webgl: d.getAttribute("data-webgl") === "yes",
    reducedMotion: d.getAttribute("data-motion") === "reduce",
    saveData: d.getAttribute("data-save") === "yes",
    coarsePointer: d.getAttribute("data-pointer") === "coarse",
  };
}

export type Ktx2Target = "astc" | "bc7" | "etc2" | "s3tc" | "none";

export interface Probe {
  ok: boolean;
  reason?: string;
  renderer: string;
  vendor: string;
  maxTextureSize: number;
  samples: number;
  ktx2: Ktx2Target;
  formats: { astc: boolean; bc7: boolean; etc2: boolean; s3tc: boolean };
}

/**
 * Full probe. Creates a throwaway context; the engine creates its own later.
 * `bypass` (test mode) accepts any context, including SwiftShader's, which
 * reports a major performance caveat.
 */
export function probeWebGL(bypass = false): Probe {
  const fail = (reason: string): Probe => ({
    ok: false,
    reason,
    renderer: "",
    vendor: "",
    maxTextureSize: 0,
    samples: 0,
    ktx2: "none",
    formats: { astc: false, bc7: false, etc2: false, s3tc: false },
  });
  const canvas = document.createElement("canvas");
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl2", {
      failIfMajorPerformanceCaveat: !bypass,
      powerPreference: "default",
    });
  } catch {
    gl = null;
  }
  if (!gl) return fail(bypass ? "no-webgl2" : "no-webgl2-or-caveat");

  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(
    dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
  );
  const vendor = String(
    dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
  );
  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const samples = Number(gl.getParameter(gl.MAX_SAMPLES));
  const formats = {
    astc: !!gl.getExtension("WEBGL_compressed_texture_astc"),
    bc7: !!gl.getExtension("EXT_texture_compression_bptc"),
    etc2: !!gl.getExtension("WEBGL_compressed_texture_etc"),
    s3tc: !!gl.getExtension("WEBGL_compressed_texture_s3tc"),
  };
  const ktx2: Ktx2Target = formats.astc
    ? "astc"
    : formats.bc7
      ? "bc7"
      : formats.etc2
        ? "etc2"
        : formats.s3tc
          ? "s3tc"
          : "none";

  gl.getExtension("WEBGL_lose_context")?.loseContext();

  if (!bypass && maxTextureSize < 4096) return { ...fail("max-texture-size"), renderer, vendor, maxTextureSize };
  return { ok: true, renderer, vendor, maxTextureSize, samples, ktx2, formats };
}

/** True inside `?test=1` runs and when RH_TEST was set at build time. */
export function isTestMode(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("test") ||
    process.env.NEXT_PUBLIC_RH_TEST === "1";
}
