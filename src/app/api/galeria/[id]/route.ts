import { getSql } from "@/server/db";
import { getPhoto } from "@/server/gallery";
import { isUuid } from "@/server/purchases";

/** Entrega uma foto da galeria. O id nunca muda para a mesma foto, então pode ficar em cache por muito tempo. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Não encontrada", { status: 404 });
  const photo = await getPhoto(getSql(), id);
  if (!photo) return new Response("Não encontrada", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mime,
      "Content-Length": String(photo.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
