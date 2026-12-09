"use client";

import { useEffect, useRef } from "react";
import { useWorld, worldStore } from "@/lib/store";
import type { WorldData } from "@/world/engine";

/**
 * A book taken off the reading-room shelf: an open spread over the world.
 * The left page carries the title, the author and when it was read; the
 * right page carries Ronan's note. Escape, the close button or a tap on the
 * backdrop puts it back.
 *
 * The book on the portico stand (`selectedWorkId === "lectern"`) opens here
 * too: `site.about`'s two pages, set as on the stand, and signed.
 */
export function BookDialog({ data }: { data: WorldData }) {
  const overlay = useWorld((s) => s.overlay);
  const selected = useWorld((s) => s.selectedWorkId);
  const ref = useRef<HTMLDialogElement>(null);
  const open = overlay === "book";
  const book = selected?.startsWith("book:") ? data.books.find((b) => b.id === selected.slice(5)) : undefined;
  const index = book ? data.books.indexOf(book) : -1;
  const about = selected === "lectern" ? data.about : undefined;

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
      if (worldStore.getState().overlay === "book") worldStore.setState({ overlay: null, selectedWorkId: null });
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const read = book ? [`Read ${book.finished}`, book.where].filter(Boolean).join(", ") : "";

  return (
    <dialog
      ref={ref}
      className={about ? "panel openbook about" : "panel openbook"}
      aria-label={about ? "A few words from Ronan" : book ? `${book.title}, from the shelf` : "A book from the shelf"}
      data-testid="book-dialog"
      onClick={(e) => {
        // A tap on the backdrop lands on the dialog element itself.
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      {about ? (
        <div className="spread">
          <section className="page verso" aria-labelledby="about-title">
            <h1 id="about-title">{about.title}</h1>
            <div className="rule" aria-hidden="true" />
            {about.pages[0].map((p, i) =>
              i === 0 ? (
                // The drop cap is the first letter alone (::first-letter would take a following apostrophe with it).
                <p key={i} className="prose first">
                  <span className="dropcap">{p[0]}</span>
                  {p.slice(1)}
                </p>
              ) : (
                <p key={i} className="prose">
                  {p}
                </p>
              ),
            )}
            <p className="folio">i</p>
          </section>
          <section className="page recto" aria-label="Continued">
            {about.pages[1].map((p, i) => (
              <p key={i} className="prose">
                {p}
              </p>
            ))}
            <p className="signature">{about.signature}</p>
            {about.signed ? <p className="signed">{about.signed}</p> : null}
            <p className="folio">ii</p>
          </section>
          <button type="button" className="dialog-close" aria-label="Close" onClick={() => ref.current?.close()}>
            ×
          </button>
        </div>
      ) : book ? (
        <div className="spread">
          <section className="page verso" aria-labelledby="book-title">
            <p className="caption">From the shelf{book.category ? ` · ${book.category}` : ""}</p>
            <h1 id="book-title">{book.title}</h1>
            {book.author ? <p className="author">{book.author}</p> : null}
            <dl className="facts">
              <div>
                <strong>{read}</strong>
              </div>
              {book.year ? <div>First published {book.year}</div> : null}
              {book.pages ? <div>{book.pages} pages</div> : null}
            </dl>
            <p className="folio">{index + 1} of {data.books.length}</p>
          </section>
          <section className="page recto" aria-label="Ronan's note">
            <p className="caption">What I thought</p>
            {book.note ? (
              book.note.split(/\n\n+/).map((p, i) => (
                <p key={i} className={i === 0 ? "note first" : "note"}>
                  {p}
                </p>
              ))
            ) : (
              <p className="note empty">Nothing written down yet. Ask me about it.</p>
            )}
            <p className="folio">Ronan Hussar</p>
          </section>
          <button type="button" className="dialog-close" aria-label="Close" onClick={() => ref.current?.close()}>
            ×
          </button>
        </div>
      ) : null}
    </dialog>
  );
}
