"use client";

import { useEffect, useRef } from "react";
import { useWorld, worldStore } from "@/lib/store";
import { uploadsPlaylistId } from "@/lib/content";
import type { WorldData } from "@/world/engine";

/** Plays a video from the screening room in a privacy-enhanced embed. */
export function VideoDialog({ data }: { data: WorldData }) {
  const overlay = useWorld((s) => s.overlay);
  const id = useWorld((s) => s.selectedVideoId);
  const ref = useRef<HTMLDialogElement>(null);
  const open = overlay === "video" && !!id;
  const video = data.feeds.videos.find((v) => v.id === id);
  // In the channel's uploads playlist, so the screen runs on to the next video.
  const list = uploadsPlaylistId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => {
      if (worldStore.getState().overlay === "video") worldStore.setState({ overlay: null, selectedVideoId: null });
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  return (
    <dialog ref={ref} className="panel video" aria-label={video?.title ?? "Video"}>
      <div className="wall-label relative">
        {open && video ? (
          <>
            <p className="caption">Screening room</p>
            <h2>{video.title}</h2>
            <div className="frame">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0${list ? `&list=${list}` : ""}`}
                title={video.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
            <p style={{ marginTop: 10 }}>
              <a href={video.url} rel="noopener">Watch on YouTube</a>
            </p>
          </>
        ) : null}
        <button type="button" className="dialog-close" aria-label="Close" onClick={() => ref.current?.close()}>
          ×
        </button>
      </div>
    </dialog>
  );
}
