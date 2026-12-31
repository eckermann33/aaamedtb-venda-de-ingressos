/**
 * Origem de quem chega ao site (para o funil de vendas). Só categorias genéricas, sem dado pessoal.
 *
 * Prioridade: parâmetro do link (?src=, ?utm_source= ou ?ref=) → site de onde a pessoa veio → "direto".
 * Exemplo de link para a bio do Instagram: https://site/?src=instagram
 */

export const SOURCE_LABELS: Record<string, string> = {
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  facebook: "Facebook",
  tiktok: "TikTok",
  twitter: "X / Twitter",
  google: "Google",
  direto: "Direto / sem origem",
  outro: "Outros sites",
};

export function sourceLabel(tag: string | null | undefined): string {
  if (!tag) return "Sem origem";
  return SOURCE_LABELS[tag] ?? tag;
}

/** Normaliza um rótulo de origem: minúsculo, sem acento, só letras, números, "-" e "_" (até 30). */
export function cleanSourceTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const tag = raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 30);
  if (!tag) return null;
  if (tag === "ig" || tag === "insta") return "instagram";
  if (tag === "wpp" || tag === "zap" || tag === "wa") return "whatsapp";
  return tag;
}

/** Classifica o endereço de onde a pessoa veio (document.referrer). */
export function sourceFromReferrer(referrer: string, ownHost: string): string {
  if (!referrer) return "direto";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "direto";
  }
  if (host === ownHost) return "direto";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return "whatsapp";
  if (/(^|\.)(facebook\.com|fb\.com|messenger\.com)$/.test(host)) return "facebook";
  if (/(^|\.)tiktok\.com$/.test(host)) return "tiktok";
  if (/(^|\.)(t\.co|twitter\.com|x\.com)$/.test(host)) return "twitter";
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return "google";
  return "outro";
}
