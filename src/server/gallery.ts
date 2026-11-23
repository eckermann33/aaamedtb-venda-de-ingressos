import type { Sql } from "./db";
import { PurchaseError } from "./purchases";

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

export type GalleryPhoto = {
  id: string;
  album: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  createdAt: Date;
};

export type GalleryAlbum = { album: string; photos: GalleryPhoto[] };

/** Confere o tipo real do arquivo pelos primeiros bytes (não confia no nome nem no tipo enviado). */
export function sniffImage(buf: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.slice(a, b));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

function cleanAlbum(raw: string): string {
  const album = raw.replace(/\s+/g, " ").trim();
  if (album.length < 1 || album.length > 80) {
    throw new PurchaseError("invalid_album", "Informe o nome da festa/álbum (até 80 caracteres).", 400);
  }
  return album;
}

export async function addPhoto(
  sql: Sql,
  input: { album: string; caption?: string | null; data: Uint8Array; width?: number | null; height?: number | null },
): Promise<string> {
  const album = cleanAlbum(input.album);
  if (input.data.length > MAX_PHOTO_BYTES) {
    throw new PurchaseError("too_large", "Foto grande demais (máximo 3 MB).", 413);
  }
  const mime = sniffImage(input.data);
  if (!mime) throw new PurchaseError("invalid_image", "Arquivo não é uma foto JPG, PNG ou WebP.", 400);
  const caption = input.caption?.trim() ? input.caption.trim().slice(0, 200) : null;
  const dim = (n: number | null | undefined) => (Number.isInteger(n) && n! > 0 && n! < 20000 ? n! : null);
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO gallery_photos (album, caption, mime, data, bytes, width, height)
    VALUES (${album}, ${caption}, ${mime}, ${Buffer.from(input.data)}, ${input.data.length}, ${dim(input.width)}, ${dim(input.height)})
    RETURNING id
  `;
  return row.id;
}

export async function deletePhoto(sql: Sql, id: string): Promise<boolean> {
  const rows = await sql`DELETE FROM gallery_photos WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}

export async function renameAlbum(sql: Sql, from: string, to: string): Promise<number> {
  const rows = await sql`UPDATE gallery_photos SET album = ${cleanAlbum(to)} WHERE album = ${from} RETURNING id`;
  return rows.length;
}

/** Álbuns com as fotos (sem os bytes), do álbum mais recente para o mais antigo. */
export async function listAlbums(sql: Sql): Promise<GalleryAlbum[]> {
  const rows = await sql<
    {
      id: string;
      album: string;
      caption: string | null;
      width: number | null;
      height: number | null;
      created_at: Date;
    }[]
  >`
    SELECT id, album, caption, width, height, created_at FROM gallery_photos
    ORDER BY max(created_at) OVER (PARTITION BY album) DESC, album, created_at ASC
  `;
  const albums: GalleryAlbum[] = [];
  for (const r of rows) {
    let a = albums[albums.length - 1];
    if (!a || a.album !== r.album) {
      a = { album: r.album, photos: [] };
      albums.push(a);
    }
    a.photos.push({
      id: r.id,
      album: r.album,
      caption: r.caption,
      width: r.width,
      height: r.height,
      createdAt: r.created_at,
    });
  }
  return albums;
}

export async function getPhoto(sql: Sql, id: string): Promise<{ mime: string; data: Buffer } | null> {
  const rows = await sql<{ mime: string; data: Buffer }[]>`SELECT mime, data FROM gallery_photos WHERE id = ${id}`;
  return rows[0] ?? null;
}
