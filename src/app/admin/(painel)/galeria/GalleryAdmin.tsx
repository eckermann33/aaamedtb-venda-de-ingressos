"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const MAX_SIDE = 1920;

/**
 * Reduz a foto no próprio navegador antes de enviar (lado maior até 1920 px, JPEG). Isso deixa o envio
 * rápido pelo 4G e, de quebra, tira os dados escondidos da câmera (como a localização GPS).
 */
async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const q of [0.85, 0.72, 0.6]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", q));
    if (blob && blob.size <= 2.8 * 1024 * 1024) return { blob, width, height };
  }
  throw new Error("grande");
}

export function UploadForm({ albums }: { albums: string[] }) {
  const router = useRouter();
  const [album, setAlbum] = useState(albums[0] ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number; failed: string[] } | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!album.trim() || files.length === 0) return;
    const failed: string[] = [];
    setProgress({ done: 0, total: files.length, failed });
    for (const [i, file] of files.entries()) {
      try {
        const { blob, width, height } = await shrink(file);
        const form = new FormData();
        form.set("album", album.trim());
        form.set("width", String(width));
        form.set("height", String(height));
        form.set("file", blob, "foto.jpg");
        const res = await fetch("/api/admin/galeria", { method: "POST", body: form });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          failed.push(`${file.name}: ${data?.error?.message ?? "erro ao enviar"}`);
        }
      } catch {
        failed.push(`${file.name}: não deu para abrir esta foto (use JPG, PNG, WebP ou HEIC do iPhone)`);
      }
      setProgress({ done: i + 1, total: files.length, failed: [...failed] });
    }
    setFiles([]);
    const input = document.getElementById("g-files") as HTMLInputElement | null;
    if (input) input.value = "";
    router.refresh();
  }

  const sending = progress !== null && progress.done < progress.total;

  return (
    <form onSubmit={send}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="g-album">Festa / álbum</label>
          <input
            id="g-album"
            className="input"
            list="g-albums"
            value={album}
            maxLength={80}
            onChange={(e) => setAlbum(e.target.value)}
            placeholder="Ex.: Chopada Final 2026"
          />
          <datalist id="g-albums">
            {albums.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <span className="hint">Escreva o nome igual para juntar as fotos no mesmo álbum.</span>
        </div>
        <div className="field">
          <label htmlFor="g-files">Fotos</label>
          <input
            id="g-files"
            className="input"
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          <span className="hint">Pode escolher várias de uma vez. Elas são reduzidas antes de enviar.</span>
        </div>
      </div>
      <button className="btn" disabled={sending || !album.trim() || files.length === 0}>
        {sending ? `Enviando ${progress!.done + 1} de ${progress!.total}…` : `Enviar ${files.length || ""} foto(s)`}
      </button>
      {progress && !sending && (
        <p className={progress.failed.length ? "field-error" : "hint"} role="status" style={{ marginTop: 10 }}>
          {progress.total - progress.failed.length} de {progress.total} foto(s) enviada(s).
          {progress.failed.map((f) => (
            <span key={f} style={{ display: "block" }}>
              {f}
            </span>
          ))}
        </p>
      )}
    </form>
  );
}

async function postJson(body: unknown) {
  const res = await fetch("/api/admin/galeria", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, message: data?.error?.message as string | undefined };
}

export function DeletePhotoButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      disabled={busy}
      onClick={async () => {
        if (!confirm("Apagar esta foto do site?")) return;
        setBusy(true);
        const r = await postJson({ action: "delete", id });
        setBusy(false);
        if (!r.ok) alert(r.message ?? "Erro ao apagar.");
        router.refresh();
      }}
    >
      Apagar
    </button>
  );
}

export function RenameAlbumButton({ album }: { album: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        const to = prompt("Novo nome do álbum:", album);
        if (!to || to.trim() === album) return;
        const r = await postJson({ action: "rename", from: album, to });
        if (!r.ok) alert(r.message ?? "Erro ao renomear.");
        router.refresh();
      }}
    >
      Renomear álbum
    </button>
  );
}
