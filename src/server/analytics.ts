import type { Sql } from "./db";

export const FUNNEL_EVENTS = ["visit", "checkout_view", "checkout_review"] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

/** Soma 1 no contador do dia (fuso de Brasília). */
export async function recordEvent(sql: Sql, event: FunnelEvent, source: string) {
  await sql`
    INSERT INTO analytics_daily (day, event, source, count)
    VALUES ((now() AT TIME ZONE 'America/Sao_Paulo')::date, ${event}, ${source}, 1)
    ON CONFLICT (day, edition, event, source) DO UPDATE SET count = analytics_daily.count + 1
  `;
}

export type FunnelStep = { key: string; label: string; count: number };
export type FunnelBySource = { source: string; visits: number; orders: number; paid: number };

/** Funil da festa atual: visitas → abriu a compra → revisou → criou pedido → pagou. */
export async function funnel(sql: Sql): Promise<{ steps: FunnelStep[]; bySource: FunnelBySource[] }> {
  const [events, orders, sources] = await Promise.all([
    sql<{ event: string; n: number }[]>`
      SELECT event, sum(count)::int AS n FROM analytics_daily WHERE edition = current_edition() GROUP BY event
    `,
    sql<{ created: number; paid: number }[]>`
      SELECT count(*)::int AS created,
             count(*) FILTER (WHERE status = 'confirmed' OR confirmed_at IS NOT NULL)::int AS paid
      FROM purchases WHERE edition = current_edition() AND source = 'online' AND lead_id IS NULL
    `,
    sql<{ source: string; visits: number; orders: number; paid: number }[]>`
      WITH v AS (
        SELECT source, sum(count)::int AS visits FROM analytics_daily
        WHERE edition = current_edition() AND event = 'visit' GROUP BY source
      ), o AS (
        SELECT coalesce(source_tag, 'sem-origem') AS source, count(*)::int AS orders,
               count(*) FILTER (WHERE status = 'confirmed' OR confirmed_at IS NOT NULL)::int AS paid
        FROM purchases WHERE edition = current_edition() AND source = 'online' AND lead_id IS NULL
        GROUP BY 1
      )
      SELECT coalesce(v.source, o.source) AS source, coalesce(v.visits, 0) AS visits,
             coalesce(o.orders, 0) AS orders, coalesce(o.paid, 0) AS paid
      FROM v FULL JOIN o ON o.source = v.source
      ORDER BY 2 DESC, 4 DESC
    `,
  ]);
  const ev = (k: string) => events.find((e) => e.event === k)?.n ?? 0;
  return {
    steps: [
      { key: "visit", label: "Entraram no site", count: ev("visit") },
      { key: "checkout_view", label: "Abriram a compra", count: ev("checkout_view") },
      { key: "checkout_review", label: "Preencheram os dados", count: ev("checkout_review") },
      { key: "created", label: "Foram para o pagamento", count: orders[0].created },
      { key: "paid", label: "Pagaram", count: orders[0].paid },
    ],
    bySource: sources,
  };
}
