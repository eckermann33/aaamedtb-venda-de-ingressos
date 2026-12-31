import type { Sql } from "./db";
import { envState } from "./deps";
import { categoryLots, loadLots } from "./lots";
import { loadSettings, readiness, type Category, type Settings } from "./settings";

/** Categoria como o público vê: preço do lote vigente e a virada para o próximo lote. */
export type PublicCategory = Category & {
  /** Preço da categoria cadastrado no painel (sem lote). */
  basePriceCents: number;
  lot: { label: string; endsAt: string | null; next: { label: string; priceCents: number } | null } | null;
  /** Todos os lotes desta categoria acabaram. */
  exhausted: boolean;
};

export type PublicSettings = Omit<Settings, "categories"> & {
  categories: PublicCategory[];
  /** Vendas realmente disponíveis (abertas, configuradas e com vagas). */
  canBuy: boolean;
  soldOut: boolean;
  minPriceCents: number | null;
  /** A data da festa já passou (horário de Brasília). */
  past: boolean;
};

/** Hoje no fuso de Brasília, no formato AAAA-MM-DD. */
export function todayBrasilia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

/** Preço efetivo de cada categoria ativa, considerando os lotes da festa atual. */
export async function publicCategories(sql: Sql, categories: Category[]): Promise<PublicCategory[]> {
  const lots = await loadLots(sql);
  const now = new Date();
  return categories
    .filter((c) => c.active)
    .map((c) => {
      const info = categoryLots(lots, c.id, now);
      const priceCents =
        info.current?.priceCents ?? (info.exhausted ? (info.lots.at(-1)?.priceCents ?? c.priceCents) : c.priceCents);
      return {
        ...c,
        basePriceCents: c.priceCents,
        priceCents,
        exhausted: info.exhausted,
        lot: info.current
          ? {
              label: info.current.label,
              endsAt: info.current.endsAt?.toISOString() ?? null,
              next: info.next ? { label: info.next.label, priceCents: info.next.priceCents } : null,
            }
          : null,
      };
    });
}

export async function getPublicSettings(sql: Sql): Promise<PublicSettings> {
  const settings = await loadSettings(sql);
  const ready = !readiness(settings, envState()).some((i) => i.blocking);
  let soldOut = false;
  if (settings.capacity !== null) {
    const [row] = await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM purchases
      WHERE edition = current_edition() AND (status = 'confirmed' OR (status = 'pending' AND expires_at > now()))
    `;
    soldOut = row.n >= settings.capacity;
  }
  const active = await publicCategories(sql, settings.categories);
  const buyable = active.filter((c) => !c.exhausted);
  // Todas as categorias com lotes esgotados também contam como esgotado.
  if (active.length > 0 && buyable.length === 0) soldOut = true;
  const past = settings.event.date !== null && settings.event.date < todayBrasilia();
  return {
    ...settings,
    categories: active,
    canBuy: settings.salesOpen && ready && !soldOut && !past,
    soldOut,
    past,
    minPriceCents: buyable.length ? Math.min(...buyable.map((c) => c.priceCents)) : null,
  };
}
