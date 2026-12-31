import type { EventInfo } from "@/config/event";

/** Sites de mapa aceitos no link da localização (evita colocar um link qualquer no botão do site). */
const MAP_HOSTS = [
  "maps.app.goo.gl",
  "goo.gl",
  "google.com",
  "www.google.com",
  "maps.google.com",
  "google.com.br",
  "www.google.com.br",
  "maps.google.com.br",
  "maps.apple.com",
  "waze.com",
  "www.waze.com",
  "ul.waze.com",
];

/** Confere se o texto é um link https de um site de mapas. */
export function isMapsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return false;
    if (!MAP_HOSTS.includes(u.hostname.toLowerCase())) return false;
    // Nos domínios do Google, só valem os caminhos de mapa.
    if (/google\.com/.test(u.hostname) && !/^\/maps/.test(u.pathname) && !u.hostname.startsWith("maps.")) return false;
    if (u.hostname === "goo.gl" && !u.pathname.startsWith("/maps")) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Link que abre a localização no app de mapas. Usa o link exato colado no painel; sem ele, faz uma
 * busca no Google Maps pelo nome + endereço do local (pode não cair no ponto exato).
 */
export function mapsHref(event: Pick<EventInfo, "mapsUrl" | "venueName" | "venueAddress">): string | null {
  if (event.mapsUrl && isMapsUrl(event.mapsUrl)) return event.mapsUrl.trim();
  const query = [event.venueName, event.venueAddress].filter((s) => s && s.trim()).join(", ");
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
