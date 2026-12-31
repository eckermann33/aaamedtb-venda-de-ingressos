import { existsSync } from "node:fs";
import { join } from "node:path";
import type { EventInfo } from "@/config/event";
import { posterOf } from "@/lib/event-display";

export type EventArt = {
  /** Banner largo do topo da página do evento (ex.: "/images/banner-chopada-final.webp"). */
  banner: string | null;
  /** Imagem de compartilhamento 1200×630, usada na prévia do link no WhatsApp/Instagram. */
  share: string | null;
};

const cache = new Map<string, EventArt>();

/**
 * Artes extras da festa, encontradas pelo nome do cartaz: para "cartaz-chopada-final.webp",
 * procura "banner-chopada-final.webp" e "og-chopada-final.jpg" em public/images.
 * Se o arquivo não existir (ex.: uma festa nova, ainda sem arte), devolve null e o site
 * simplesmente não mostra o banner — nada quebra.
 */
export function eventArt(e: Pick<EventInfo, "poster">): EventArt {
  const slug = posterOf(e)?.match(/^\/images\/cartaz-([a-z0-9-]+)\.[a-z]+$/)?.[1];
  if (!slug) return { banner: null, share: null };
  const cached = cache.get(slug);
  // Em desenvolvimento, confere de novo a cada vez (para a arte aparecer assim que o arquivo é salvo).
  if (cached && process.env.NODE_ENV === "production") return cached;
  const find = (file: string) =>
    existsSync(join(process.cwd(), "public", "images", file)) ? `/images/${file}` : null;
  const art = { banner: find(`banner-${slug}.webp`), share: find(`og-${slug}.jpg`) };
  cache.set(slug, art);
  return art;
}
