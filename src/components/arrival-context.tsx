"use client";

import { createContext, useContext } from "react";

export interface ArrivalApi {
  requestWorld(): void;
  enterWalk(): void;
  /** Reduced motion, Save-Data: world offered by button, not auto-loaded. */
  offerOnly: boolean;
  unsupported: boolean;
  sizeLabel: string;
}

export const ArrivalContext = createContext<ArrivalApi>({
  requestWorld: () => undefined,
  enterWalk: () => undefined,
  offerOnly: false,
  unsupported: false,
  sizeLabel: "≈3 MB",
});

export function useArrival() {
  return useContext(ArrivalContext);
}
