"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { hydrateWorldStore, worldStore, useWorld } from "@/lib/store";
import { isTestMode, probeWebGL, readFlags } from "@/lib/capabilities";
import { guessTier, isTier, loadSavedTier } from "@/lib/tier";
import type { World, WorldData } from "@/world/engine";
import { ArrivalContext } from "./arrival-context";

const WorldUI = lazy(() => import("./world-ui/world-ui").then((m) => ({ default: m.WorldUI })));

/**
 * Poster, canvas host, scroll link and capability check. The poster is the
 * LCP; once the engine is ready the live view takes over from the same
 * camera position. Scrolling the entrance maps to the arrival spline.
 */
export function ArrivalStage({ data, deepLink, children }: { data: WorldData; deepLink?: string; children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const status = useWorld((s) => s.engineStatus);
  const mode = useWorld((s) => s.mode);
  // Flags were set on <html> by the inline <head> script before paint; they never change.
  const flags = useSyncExternalStore(noopSubscribe, cachedFlags, () => null);
  const requested = useRef(false);

  useEffect(() => {
    hydrateWorldStore();
  }, []);

  const test = useMemo(() => (typeof window !== "undefined" ? isTestMode() : false), []);
  const offerOnly = !!flags && (flags.reducedMotion || flags.saveData);
  const unsupported = status === "unsupported" || (!!flags && !flags.webgl && !test);

  const loadWorld = useCallback(async () => {
    if (requested.current || worldRef.current) return;
    requested.current = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const q = new URLSearchParams(location.search);
    const probe = probeWebGL(test);
    if (!probe.ok) {
      document.documentElement.setAttribute("data-webgl", "no");
      worldStore.setState({ engineStatus: "unsupported", engineError: probe.reason, rendererName: probe.renderer });
      return;
    }
    worldStore.setState({ engineStatus: "loading", rendererName: probe.renderer });
    const st = worldStore.getState();
    const override = q.get("tier");
    const saved = loadSavedTier();
    const tier = test && !isTier(override)
      ? "low"
      : guessTier({
          override,
          saved,
          coarsePointer: st.touch,
          deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
          hardwareConcurrency: navigator.hardwareConcurrency,
          saveData: !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
        });
    try {
      const { createWorld } = await import("@/world/engine");
      const world = await createWorld(canvas, data, {
        probe,
        tier,
        reducedMotion: st.reducedMotion,
        touch: st.touch,
        test,
        debug: q.has("debug"),
        fixedTime: q.has("t") ? Number(q.get("t")) : test ? 1000 : undefined,
        // A return visit already measured this device; don't hold the sky up for it again.
        skipBenchmark: test || isTier(override) || saved !== null,
      });
      worldRef.current = world;
      world.setArrivalProgress(scrollProgress());
    } catch (e) {
      console.error(e);
      worldStore.setState({ engineStatus: "failed", engineError: e instanceof Error ? e.message : String(e) });
    }
  }, [data, test]);

  // Auto-load after the LCP, on idle, only on capable devices without Save-Data.
  useEffect(() => {
    if (!flags) return;
    if (unsupported) {
      worldStore.setState({ engineStatus: "unsupported" });
      return;
    }
    if (offerOnly) return;
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = (cb: () => void) => (hasIdle ? window.requestIdleCallback(cb, { timeout: 2500 }) : window.setTimeout(cb, 800));
    const cancel = (id: number) => (hasIdle ? window.cancelIdleCallback(id) : window.clearTimeout(id));
    // Wait for the poster (LCP candidate) to be decoded first.
    let id = 0;
    const poster = document.querySelector<HTMLImageElement>(".stage-poster img");
    const go = () => {
      id = idle(() => void loadWorld());
    };
    if (poster && !poster.complete) poster.addEventListener("load", go, { once: true });
    else go();
    return () => cancel(id);
  }, [flags, offerOnly, unsupported, loadWorld]);

  // Lift the scroll hold once the greeting has handed over to the live view
  // (its CSS fade: 1200 ms delay + 900 ms), or at once when no live view is
  // coming. A stalled load never keeps the page locked past HOLD_MAX_MS.
  useEffect(() => {
    if (!flags) return;
    const release = () => document.documentElement.removeAttribute("data-arriving");
    const noWorld = offerOnly || unsupported || status === "failed";
    if (noWorld) return release();
    if (status !== "ready") return;
    const id = window.setTimeout(release, test ? 0 : GREETING_HANDOVER_MS);
    return () => window.clearTimeout(id);
  }, [flags, offerOnly, unsupported, status, test]);
  useEffect(() => {
    const id = window.setTimeout(() => document.documentElement.removeAttribute("data-arriving"), HOLD_MAX_MS);
    return () => window.clearTimeout(id);
  }, []);

  // Scroll → arrival progress, read in the render loop through the store.
  useEffect(() => {
    if (status !== "ready") return;
    const onScroll = () => worldRef.current?.setArrivalProgress(scrollProgress());
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [status]);

  // Walk mode: page content inert, canvas takes the pointer.
  useEffect(() => {
    document.documentElement.setAttribute("data-mode", mode);
    const entrance = document.querySelector<HTMLElement>(".entrance");
    if (entrance) entrance.inert = mode === "walk";
    return () => {
      document.documentElement.removeAttribute("data-mode");
      if (entrance) entrance.inert = false;
    };
  }, [mode]);

  useEffect(() => () => worldRef.current?.dispose(), []);

  const enterWalk = useCallback(() => {
    const w = worldRef.current;
    if (!w) return;
    w.enterWalk();
    if (deepLink) w.goTo(deepLink);
  }, [deepLink]);

  const api = useMemo(
    () => ({ requestWorld: () => void loadWorld(), enterWalk, offerOnly, unsupported, sizeLabel: "≈3 MB" }),
    [loadWorld, enterWalk, offerOnly, unsupported],
  );

  const live = status === "ready";
  return (
    <ArrivalContext.Provider value={api}>
      <div className="stage" aria-hidden="true">
        <div className="stage-poster" data-hidden={live ? "true" : "false"}>
          <picture>
            <img src="/poster/arrival.svg" alt="" width={2560} height={1440} fetchPriority="high" decoding="async" />
          </picture>
        </div>
        <canvas ref={canvasRef} className="stage-canvas" data-live={live ? "true" : "false"} data-testid="world-canvas" />
      </div>
      {children}
      {status === "ready" ? (
        <Suspense fallback={null}>
          <WorldUI world={worldRef} data={data} />
        </Suspense>
      ) : null}
    </ArrivalContext.Provider>
  );
}

/** The greeting's fade-out on the live cue, in globals.css (.welcome-title). */
const GREETING_HANDOVER_MS = 2100;
/** Longest the arrival holds the page still while the world is loading. */
const HOLD_MAX_MS = 15000;

const noopSubscribe = () => () => undefined;
let flagsCache: ReturnType<typeof readFlags> | null = null;
function cachedFlags() {
  return (flagsCache ??= readFlags());
}

/** 0..1 over the entrance sections (the whole document scroll). */
function scrollProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (max <= 0) return 0;
  return Math.min(1, Math.max(0, window.scrollY / max));
}
