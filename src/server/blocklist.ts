import { findBlock, type BlockRule } from "@/lib/blocklist-match";
import { phoneDigits } from "@/lib/contact";
import { cleanName, searchableName } from "@/lib/validation";
import type { Sql, TxSql } from "./db";
import { PurchaseError } from "./purchases";

export type BlockedPerson = BlockRule & { createdAt: Date };

type Row = {
  id: string | number;
  full_name: string | null;
  phone: string | null;
  reason: string | null;
  created_at: Date;
};

export async function listBlocked(sql: Sql | TxSql): Promise<BlockedPerson[]> {
  const rows = await sql<Row[]>`
    SELECT id, full_name, phone, reason, created_at FROM blocked_people ORDER BY created_at DESC, id DESC
  `;
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: r.full_name,
    phone: r.phone,
    reason: r.reason,
    createdAt: r.created_at,
  }));
}

export async function addBlocked(
  sql: Sql,
  input: { fullName?: string | null; phone?: string | null; reason?: string | null },
  adminId: number | null,
): Promise<BlockedPerson> {
  const name = input.fullName?.trim() ? cleanName(input.fullName) : null;
  const rawPhone = input.phone?.trim() ? input.phone.trim() : null;
  const phone = rawPhone ? phoneDigits(rawPhone) : null;
  if (rawPhone && !phone) {
    throw new PurchaseError("invalid_phone", "Telefone inválido. Use DDD + número, só números.", 400);
  }
  if (!name && !phone) throw new PurchaseError("validation", "Informe o nome, o telefone ou os dois.", 400);
  if (name && (name.length < 3 || name.length > 120)) {
    throw new PurchaseError("invalid_name", "Nome muito curto ou longo demais.", 400);
  }
  const reason = input.reason?.trim() ? input.reason.trim().slice(0, 200) : null;
  const [row] = await sql<Row[]>`
    INSERT INTO blocked_people (full_name, name_search, phone, reason, created_by)
    VALUES (${name}, ${name ? searchableName(name) : null}, ${phone}, ${reason}, ${adminId})
    RETURNING id, full_name, phone, reason, created_at
  `;
  return {
    id: Number(row.id),
    fullName: row.full_name,
    phone: row.phone,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export async function removeBlocked(sql: Sql, id: number): Promise<boolean> {
  const rows = await sql`DELETE FROM blocked_people WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}

/** Confere nomes e telefone contra a lista de bloqueio. */
export async function checkBlocked(sql: Sql | TxSql, names: string[], phone: string | null) {
  const rules = await listBlocked(sql);
  if (rules.length === 0) return null;
  return findBlock(rules, names, phone);
}

/** Mensagem para quem tenta comprar pelo site: não revela o motivo nem que existe uma lista. */
export const BLOCKED_PUBLIC_MESSAGE =
  "Não foi possível concluir esta compra. Se acha que é um engano, fale com a organização pelo WhatsApp.";

export type BlockedTicket = {
  name: string;
  category: string;
  ticketCode: string;
  ruleId: number;
  reason: string | null;
};

/** Ingressos confirmados da festa atual que batem com alguém bloqueado (compras feitas antes do bloqueio, por exemplo). */
export async function blockedTickets(sql: Sql): Promise<BlockedTicket[]> {
  const rules = await listBlocked(sql);
  if (rules.length === 0) return [];
  const rows = await sql<
    { full_name: string; buyer_phone: string | null; category_label: string; ticket_code: string }[]
  >`
    SELECT full_name, buyer_phone, category_label, ticket_code FROM purchases
    WHERE status = 'confirmed' AND edition = current_edition()
    ORDER BY name_search
  `;
  const out: BlockedTicket[] = [];
  for (const r of rows) {
    const hit = findBlock(rules, [r.full_name], r.buyer_phone);
    if (hit) {
      out.push({
        name: r.full_name,
        category: r.category_label,
        ticketCode: r.ticket_code,
        ruleId: hit.rule.id,
        reason: hit.rule.reason,
      });
    }
  }
  return out;
}
