import { phoneKey } from "@/lib/blocklist-match";
import { phoneDigits } from "@/lib/contact";
import { cleanName, validateFullName } from "@/lib/validation";
import type { Sql } from "./db";
import { PurchaseError } from "./purchases";

export type ContactKind = "waitlist" | "notify";

export type ContactSignup = {
  id: number;
  kind: ContactKind;
  edition: number;
  fullName: string;
  phone: string;
  categoryId: string | null;
  createdAt: Date;
  contactedAt: Date | null;
  /** A pessoa já tem ingresso confirmado na festa atual (pelo celular). */
  hasTicket: boolean;
};

/** Cadastro feito pelo site: lista de espera (esgotado) ou "me avise" (vendas fechadas / próxima festa). */
export async function addSignup(
  sql: Sql,
  input: { kind: ContactKind; fullName: string; phone: string; categoryId?: string | null; consent: boolean },
): Promise<{ created: boolean }> {
  if (!input.consent) {
    throw new PurchaseError("consent", "Marque que aceita receber a mensagem no WhatsApp.", 400);
  }
  const nameError = validateFullName(input.fullName);
  if (nameError) throw new PurchaseError("invalid_name", nameError, 400);
  const phone = phoneDigits(input.phone);
  if (!phone) throw new PurchaseError("invalid_phone", "Informe um celular/WhatsApp com DDD, só com números.", 400);
  const categoryId = input.categoryId && /^[a-z0-9-]{2,32}$/.test(input.categoryId) ? input.categoryId : null;
  const rows = await sql<{ inserted: boolean }[]>`
    INSERT INTO contact_signups (kind, full_name, phone, category_id)
    VALUES (${input.kind}, ${cleanName(input.fullName)}, ${phone}, ${categoryId})
    ON CONFLICT (kind, edition, phone) DO UPDATE SET full_name = EXCLUDED.full_name,
      category_id = coalesce(EXCLUDED.category_id, contact_signups.category_id), consent_at = now()
    RETURNING (xmax = 0) AS inserted
  `;
  return { created: rows[0].inserted };
}

type Row = {
  id: string | number;
  kind: ContactKind;
  edition: number;
  full_name: string;
  phone: string;
  category_id: string | null;
  created_at: Date;
  contacted_at: Date | null;
};

/**
 * Contatos de um tipo. Lista de espera: só da festa atual, na ordem de chegada.
 * "Me avise": de todas as festas, um por celular (o cadastro mais recente).
 */
export async function listSignups(sql: Sql, kind: ContactKind): Promise<ContactSignup[]> {
  const rows =
    kind === "waitlist"
      ? await sql<Row[]>`
          SELECT id, kind, edition, full_name, phone, category_id, created_at, contacted_at FROM contact_signups
          WHERE kind = 'waitlist' AND edition = current_edition() ORDER BY created_at ASC, id ASC
        `
      : await sql<Row[]>`
          SELECT DISTINCT ON (phone) id, kind, edition, full_name, phone, category_id, created_at, contacted_at
          FROM contact_signups WHERE kind = 'notify' ORDER BY phone, created_at DESC
        `;
  const buyers = await sql<{ buyer_phone: string }[]>`
    SELECT DISTINCT buyer_phone FROM purchases
    WHERE edition = current_edition() AND status = 'confirmed' AND buyer_phone IS NOT NULL
  `;
  const bought = new Set(buyers.map((b) => phoneKey(b.buyer_phone)));
  const list = rows.map((r) => ({
    id: Number(r.id),
    kind: r.kind,
    edition: r.edition,
    fullName: r.full_name,
    phone: r.phone,
    categoryId: r.category_id,
    createdAt: r.created_at,
    contactedAt: r.contacted_at,
    hasTicket: bought.has(phoneKey(r.phone)),
  }));
  if (kind === "notify") list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return list;
}

export async function markSignupContacted(sql: Sql, id: number, contacted: boolean): Promise<boolean> {
  const rows = await sql`
    UPDATE contact_signups SET contacted_at = ${contacted ? sql`now()` : null} WHERE id = ${id} RETURNING id
  `;
  return rows.length > 0;
}

export async function deleteSignup(sql: Sql, id: number): Promise<boolean> {
  const rows = await sql`DELETE FROM contact_signups WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}
