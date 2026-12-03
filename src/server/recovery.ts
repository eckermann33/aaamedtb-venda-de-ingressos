import { phoneKey } from "@/lib/blocklist-match";
import type { Sql } from "./db";

export type Abandoned = {
  /** Id do pedido mais recente da pessoa (o link "refazer" usa este). */
  id: string;
  names: string[];
  phone: string;
  categories: string[];
  amountCents: number;
  status: string;
  /** Ainda dentro do prazo de pagamento (pode estar pagando agora). */
  inProgress: boolean;
  attempts: number;
  createdAt: Date;
  contactedAt: Date | null;
};

type Row = {
  id: string;
  lead_id: string | null;
  full_name: string;
  name_search: string;
  buyer_phone: string | null;
  category_label: string;
  amount_cents: number;
  status: string;
  expires_at: Date;
  created_at: Date;
  recovery_contacted_at: Date | null;
};

/**
 * Quem começou a compra pelo site e não terminou: pedidos não pagos da festa atual de pessoas que
 * não têm nenhum ingresso confirmado (nem pelo celular, nem pelo nome). Um item por celular,
 * com o pedido mais recente.
 */
export async function abandonedOrders(sql: Sql): Promise<Abandoned[]> {
  const rows = await sql<Row[]>`
    SELECT id, lead_id, full_name, name_search, buyer_phone, category_label, amount_cents, status, expires_at,
           created_at, recovery_contacted_at
    FROM purchases
    WHERE edition = current_edition() AND source = 'online'
    ORDER BY created_at ASC
  `;
  const confirmedPhones = new Set<string>();
  const confirmedNames = new Set<string>();
  for (const r of rows) {
    if (r.status !== "confirmed") continue;
    const k = phoneKey(r.buyer_phone);
    if (k) confirmedPhones.add(k);
    if (r.name_search) confirmedNames.add(r.name_search);
  }
  const orders = new Map<string, Row[]>();
  for (const r of rows) {
    const lead = r.lead_id ?? r.id;
    orders.set(lead, [...(orders.get(lead) ?? []), r]);
  }
  const now = Date.now();
  const byPhone = new Map<string, Abandoned>();
  for (const [leadId, tickets] of orders) {
    const lead = tickets.find((t) => t.id === leadId);
    if (!lead || !lead.buyer_phone || lead.status === "confirmed" || lead.status === "refunded") continue;
    const key = phoneKey(lead.buyer_phone)!;
    if (confirmedPhones.has(key)) continue;
    if (tickets.some((t) => confirmedNames.has(t.name_search))) continue;
    const item: Abandoned = {
      id: leadId,
      names: tickets.map((t) => t.full_name),
      phone: lead.buyer_phone,
      categories: tickets.map((t) => t.category_label),
      amountCents: tickets.reduce((n, t) => n + t.amount_cents, 0),
      status: lead.status,
      inProgress: lead.status === "pending" && lead.expires_at.getTime() > now,
      attempts: (byPhone.get(key)?.attempts ?? 0) + 1,
      createdAt: lead.created_at,
      contactedAt: lead.recovery_contacted_at ?? byPhone.get(key)?.contactedAt ?? null,
    };
    byPhone.set(key, item);
  }
  return [...byPhone.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function markRecoveryContacted(sql: Sql, leadId: string, contacted: boolean): Promise<boolean> {
  const rows = await sql`
    UPDATE purchases SET recovery_contacted_at = ${contacted ? sql`now()` : null}
    WHERE id = ${leadId} AND lead_id IS NULL AND source = 'online' AND edition = current_edition()
    RETURNING id
  `;
  return rows.length > 0;
}

/** Dados de um pedido não pago para preencher a compra de novo ("refazer pedido"). */
export async function reorderData(
  sql: Sql,
  leadId: string,
): Promise<{ phone: string; tickets: { fullName: string; categoryId: string; camarote: boolean }[] } | null> {
  const rows = await sql<
    {
      id: string;
      full_name: string;
      category_id: string;
      camarote: boolean;
      buyer_phone: string | null;
      status: string;
    }[]
  >`
    SELECT id, full_name, category_id, camarote, buyer_phone, status FROM purchases
    WHERE (id = ${leadId} OR lead_id = ${leadId}) AND source = 'online' AND edition = current_edition()
    ORDER BY (lead_id IS NULL) DESC, created_at, id
  `;
  const lead = rows[0];
  if (!lead || lead.id !== leadId || lead.status === "confirmed") return null;
  return {
    phone: lead.buyer_phone ?? "",
    tickets: rows.map((r) => ({ fullName: r.full_name, categoryId: r.category_id, camarote: r.camarote })),
  };
}
