"use client";

import { useCallback, useEffect, useState } from "react";

type Photo = { id: string; caption: string | null; width: number | null; height: number | null };

/** Grade de fotos de um álbum; tocar numa foto abre em tela cheia (setas/arrastar para passar). */
export default function AlbumGrid({ album, photos }: { album: string; photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)),
    [photos.length],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close, step]);

  const [touchX, setTouchX] = useState<number | null>(null);
  const current = open !== null ? photos[open] : null;

  return (
    <>
      <ul className="gallery-grid">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button type="button" onClick={() => setOpen(i)} aria-label={`Abrir foto ${i + 1} de ${album}`}>
              <img
                src={`/api/galeria/${p.id}`}
                alt={p.caption ?? `Foto ${i + 1} de ${album}`}
                loading="lazy"
                decoding="async"
                width={p.width ?? undefined}
                height={p.height ?? undefined}
              />
            </button>
          </li>
        ))}
      </ul>
      {current && open !== null && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Foto ${open + 1} de ${photos.length}`}
          onClick={close}
          onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX === null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
            setTouchX(null);
          }}
        >
          <img
            src={`/api/galeria/${current.id}`}
            alt={current.caption ?? `Foto ${open + 1} de ${album}`}
            onClick={(e) => e.stopPropagation()}
          />
          <p className="lightbox-caption">
            {current.caption ? `${current.caption} · ` : ""}
            {open + 1}/{photos.length}
          </p>
          {photos.length > 1 && (
            <>
              <button
                type="button"
                className="lightbox-nav prev"
                aria-label="Foto anterior"
                onClick={(e) => (e.stopPropagation(), step(-1))}
              >
                ‹
              </button>
              <button
                type="button"
                className="lightbox-nav next"
                aria-label="Próxima foto"
                onClick={(e) => (e.stopPropagation(), step(1))}
              >
                ›
              </button>
            </>
          )}
          <button type="button" className="lightbox-close" aria-label="Fechar" onClick={close}>
            ×
          </button>
        </div>
      )}
    </>
  );
}
