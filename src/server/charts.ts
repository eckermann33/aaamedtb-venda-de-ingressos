import type { Sql } from "./db";

export type DayPoint = { day: string; tickets: number; revenueCents: number };
export type HourPoint = { hour: number; tickets: number };
export type CategoryPoint = { label: string; tickets: number; revenueCents: number };

/**
 * Ingressos pagos da festa atual por dia, por hora do dia e por categoria (horário de Brasília).
 * Conta só o valor do ingresso (sem a taxa) e deixa as cortesias da atlética de fora.
 */
export async function salesCharts(sql: Sql): Promise<{
  byDay: DayPoint[];
  byHour: HourPoint[];
  byCategory: CategoryPoint[];
  site: number;
  manual: number;
}> {
  const base = sql`
    FROM purchases
    WHERE edition = current_edition() AND status = 'confirmed' AND NOT athletic
  `;
  const when = sql`(coalesce(confirmed_at, created_at) AT TIME ZONE 'America/Sao_Paulo')`;
  const [byDay, byHour, byCategory, split] = await Promise.all([
    sql<{ day: string; tickets: number; revenue: number }[]>`
      SELECT to_char(${when}::date, 'YYYY-MM-DD') AS day, count(*)::int AS tickets,
             coalesce(sum(ticket_price_cents + coalesce(camarote_extra_cents, 0)), 0)::int AS revenue
      ${base} GROUP BY 1 ORDER BY 1
    `,
    sql<{ hour: number; tickets: number }[]>`
      SELECT extract(hour FROM ${when})::int AS hour, count(*)::int AS tickets ${base} GROUP BY 1 ORDER BY 1
    `,
    sql<{ label: string; tickets: number; revenue: number }[]>`
      SELECT category_label AS label, count(*)::int AS tickets,
             coalesce(sum(ticket_price_cents + coalesce(camarote_extra_cents, 0)), 0)::int AS revenue
      ${base} GROUP BY 1 ORDER BY 2 DESC
    `,
    sql<{ site: number; manual: number }[]>`
      SELECT count(*) FILTER (WHERE source = 'online')::int AS site,
             count(*) FILTER (WHERE source = 'manual')::int AS manual
      ${base}
    `,
  ]);
  // Preenche os dias sem venda entre o primeiro e o último, para o gráfico não pular dias.
  const days: DayPoint[] = [];
  if (byDay.length > 0) {
    const map = new Map(byDay.map((d) => [d.day, d]));
    const cur = new Date(`${byDay[0].day}T12:00:00Z`);
    const end = new Date(`${byDay[byDay.length - 1].day}T12:00:00Z`);
    while (cur <= end && days.length < 400) {
      const key = cur.toISOString().slice(0, 10);
      const d = map.get(key);
      days.push({ day: key, tickets: d?.tickets ?? 0, revenueCents: d?.revenue ?? 0 });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  }
  const hours: HourPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    tickets: byHour.find((h) => h.hour === hour)?.tickets ?? 0,
  }));
  return {
    byDay: days,
    byHour: hours,
    byCategory: byCategory.map((c) => ({ label: c.label, tickets: c.tickets, revenueCents: c.revenue })),
    site: split[0].site,
    manual: split[0].manual,
  };
}
