"use client";

import type { RefObject } from "react";
import type { World, WorldData } from "@/world/engine";
import { Hud } from "./hud";
import { LabelDialog } from "./label-dialog";
import { VideoDialog } from "./video-dialog";
import { MapDialog } from "./map";
import { ComputerDialog } from "./computer-dialog";
import { BookDialog } from "./book-dialog";
import { RemoteDialog } from "./remote-dialog";

/** The HUD and dialogs, loaded with the engine. */
export function WorldUI({ world, data }: { world: RefObject<World | null>; data: WorldData }) {
  return (
    <>
      <Hud data={data} />
      <LabelDialog world={world} data={data} />
      <VideoDialog data={data} />
      <MapDialog world={world} />
      <ComputerDialog data={data} />
      <BookDialog data={data} />
      <RemoteDialog world={world} data={data} />
    </>
  );
}
