import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, Bowlby_One, Kalam, Knewave } from "next/font/google";
import { headers } from "next/headers";
import { cache } from "react";
import type { EventInfo } from "@/config/event";
import { accentStyle, posterOf } from "@/lib/event-display";
import { getSql } from "@/server/db";
import { env } from "@/server/env";
import { eventArt } from "@/server/event-art";
import "./globals.css";
// Visual das páginas públicas (evento, compra, confirmação). Não altera o painel /admin.
import "./site.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const label = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-label" });
const display = Bowlby_One({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const brush = Knewave({ subsets: ["latin"], weight: "400", variable: "--font-brush" });
const hand = Kalam({ subsets: ["latin"], weight: "700", variable: "--font-hand" });

/** Festa atual (lida uma vez por requisição): nome, cartaz e cor de destaque. */
const currentEvent = cache(async (): Promise<EventInfo | null> => {
  try {
    const [row] = await getSql()<{ event: EventInfo }[]>`SELECT event FROM settings WHERE id = 1`;
    return row?.event ?? null;
  } catch {
    // Sem banco (ex.: antes da migração): usa o visual e o título genéricos.
    return null;
  }
});

/** Título e prévia de link (WhatsApp/Instagram) com o nome e a arte da festa atual. */
export async function generateMetadata(): Promise<Metadata> {
  const event = await currentEvent();
  const name = event?.name ?? "Ingressos";
  const description = `Ingressos oficiais da ${name} — Atlética de Medicina Invictus (A.A.A.MED.TB). Pague com Pix ou cartão.`;
  const poster = event ? posterOf(event) : null;
  // Imagem 1200×630 feita para a prévia do link; sem ela, a prévia usa o cartaz (como antes).
  const share = event ? eventArt(event).share : null;
  const images = share
    ? [{ url: share, width: 1200, height: 630, alt: `${name} — ingressos online` }]
    : poster
      ? [{ url: poster, alt: `Cartaz oficial da ${name}` }]
      : undefined;
  return {
    metadataBase: new URL(env.appUrl),
    title: {
      default: `${name} — Ingressos | Atlética Invictus`,
      template: "%s | Atlética Invictus",
    },
    description,
    openGraph: {
      locale: "pt_BR",
      type: "website",
      siteName: "Atlética Invictus",
      ...(images ? { images } : {}),
    },
    // Com a imagem larga, o link aparece como cartão grande também no X/Twitter.
    ...(share ? { twitter: { card: "summary_large_image", images: [new URL(share, env.appUrl).toString()] } } : {}),
  };
}

export const viewport: Viewport = {
  themeColor: "#050805",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Lê os cabeçalhos para que todas as páginas sejam renderizadas por requisição (nonce da CSP).
  await headers();
  const event = await currentEvent();
  const accent = event ? accentStyle(event) : undefined;
  return (
    <html
      lang="pt-BR"
      className={`${body.variable} ${label.variable} ${display.variable} ${brush.variable} ${hand.variable}`}
    >
      <body style={accent as React.CSSProperties | undefined} data-accent={accent ? "" : undefined}>
        <a className="skip-link" href="#conteudo">
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
