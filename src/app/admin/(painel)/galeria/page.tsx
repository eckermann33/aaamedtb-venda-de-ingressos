import Link from "next/link";
import { getSql } from "@/server/db";
import { listAlbums } from "@/server/gallery";
import { DeletePhotoButton, RenameAlbumButton, UploadForm } from "./GalleryAdmin";

export const dynamic = "force-dynamic";

export default async function GalleryAdminPage() {
  const albums = await listAlbums(getSql());
  return (
    <>
      <h1 className="admin-title">Fotos das festas</h1>
      <p className="admin-sub">
        As fotos aparecem para todo mundo em <Link href="/galeria">/galeria</Link> (link &quot;Fotos&quot; no topo do
        site), separadas por festa. Só poste fotos em que as pessoas aparecem de boa: se alguém pedir para tirar, apague
        aqui.
      </p>

      <div className="panel" style={{ marginTop: 0 }}>
        <h2>Enviar fotos</h2>
        <UploadForm albums={albums.map((a) => a.album)} />
      </div>

      {albums.map((a) => (
        <div className="panel" key={a.album}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, flex: 1 }}>
              {a.album} <span className="hint">({a.photos.length})</span>
            </h2>
            <RenameAlbumButton album={a.album} />
          </div>
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: "12px 0 0",
              display: "grid",
              gap: 10,
              gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            }}
          >
            {a.photos.map((p) => (
              <li key={p.id} style={{ display: "grid", gap: 6 }}>
                <img
                  src={`/api/galeria/${p.id}`}
                  alt=""
                  loading="lazy"
                  style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8 }}
                />
                <DeletePhotoButton id={p.id} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
