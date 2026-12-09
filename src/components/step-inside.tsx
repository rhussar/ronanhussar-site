"use client";

import { useWorld } from "@/lib/store";
import { useArrival } from "./arrival-context";

/**
 * The way in: walks into the world once the engine is ready, offers to load
 * it for Save-Data and reduced-motion visitors, and says what it is doing
 * while it warms up. Nothing to click when there is no world to open.
 */
export function StepInside({ testId = "step-inside" }: { testId?: string }) {
  const status = useWorld((s) => s.engineStatus);
  const { requestWorld, enterWalk, offerOnly, unsupported, sizeLabel } = useArrival();
  if (unsupported || status === "unsupported") {
    return (
      <span className="status">
        This browser can&apos;t open the 3D villa. Everything in it is on the{" "}
        <a href="/catalogue">catalogue</a>.
      </span>
    );
  }
  if (status === "ready") {
    return (
      <button type="button" className="button" onClick={enterWalk} data-testid={testId}>
        Step inside
      </button>
    );
  }
  if (offerOnly && status === "idle") {
    return (
      <button type="button" className="button" onClick={requestWorld} data-testid={`${testId}-offer`}>
        Walk in ({sizeLabel})
      </button>
    );
  }
  if (status === "loading" || status === "benchmarking") {
    return (
      <button type="button" className="button" disabled>
        {status === "benchmarking" ? "Warming up\u2026" : "Opening\u2026"}
      </button>
    );
  }
  if (status === "failed") {
    return (
      <span className="status">
        The villa couldn&apos;t open on this device. Everything in it is on the{" "}
        <a href="/catalogue">catalogue</a>.
      </span>
    );
  }
  return null;
}
