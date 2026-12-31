import type { Metadata } from "next";
import Link from "next/link";
import { Satin, SiteFooter, SiteHeader } from "@/components/site";
import { getSql } from "@/server/db";
import { listAlbums } from "@/server/gallery";
import { getPublicSettings } from "@/server/public";
import AlbumGrid from "./Lightbox";

export const metadata: Metadata = { title: "Fotos das últimas festas" };
export const dynamic = "force-dynamic";

export default async function GalleryPage() {
  const sql = getSql();
  const [s, albums] = await Promise.all([getPublicSettings(sql), listAlbums(sql)]);
  return (
    <>
      <Satin />
      <SiteHeader cta={s.canBuy} />
      <main id="conteudo" className="section">
        <div className="container">
          <span className="label">Invictus</span>
          <h1 className="section-title">
            Fotos das <em>últimas festas</em>
          </h1>
          {albums.length === 0 ? (
            <p className="hint">As fotos das festas vão aparecer aqui em breve.</p>
          ) : (
            albums.map((a) => (
              <section key={a.album} className="gallery-album" aria-label={a.album}>
                <h2>
                  {a.album} <small>{a.photos.length} foto(s)</small>
                </h2>
                <AlbumGrid
                  album={a.album}
                  photos={a.photos.map((p) => ({ id: p.id, caption: p.caption, width: p.width, height: p.height }))}
                />
              </section>
            ))
          )}
          {s.canBuy && (
            <p style={{ marginTop: 28 }}>
              <Link href="/comprar" className="btn btn-lg">
                Garantir meu ingresso da próxima
              </Link>
            </p>
          )}
        </div>
      </main>
      <SiteFooter event={s.event} />
    </>
  );
}
