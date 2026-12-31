"use client";

import { useEffect } from "react";
import { cleanSourceTag, sourceFromReferrer } from "@/lib/source";

const KEY = "invictus:origem";
const TTL_MS = 30 * 24 * 3600_000;

/**
 * Origem de quem está no site. A primeira origem conhecida vale por 30 dias neste aparelho
 * (quem veio do Instagram e voltou depois direto continua contando como Instagram).
 */
export function currentSource(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromLink = cleanSourceTag(params.get("src") ?? params.get("utm_source") ?? params.get("ref"));
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { s: string; t: number } | null;
    if (fromLink) {
      localStorage.setItem(KEY, JSON.stringify({ s: fromLink, t: Date.now() }));
      return fromLink;
    }
    if (saved && Date.now() - saved.t < TTL_MS && cleanSourceTag(saved.s)) return cleanSourceTag(saved.s)!;
    const ref = sourceFromReferrer(document.referrer, window.location.hostname);
    if (ref !== "direto") localStorage.setItem(KEY, JSON.stringify({ s: ref, t: Date.now() }));
    return ref;
  } catch {
    return "direto";
  }
}

export type TrackEvent = "visit" | "checkout_view" | "checkout_review";

/** Conta um passo do funil (uma vez por aba). Não usa cookie nem guarda nada que identifique a pessoa. */
export function track(event: TrackEvent) {
  try {
    if (navigator.webdriver) return;
    const flag = `invictus:ev:${event}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
  } catch {
    /* armazenamento bloqueado: conta mesmo assim */
  }
  void fetch("/api/ev", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ e: event, s: currentSource() }),
    keepalive: true,
  }).catch(() => null);
}

/** Coloque na página para contar a visita. */
export function Track({ event }: { event: TrackEvent }) {
  useEffect(() => track(event), [event]);
  return null;
}
