import type { Sql, TxSql } from "./db";
import { PurchaseError } from "./purchases";

export type Lot = {
  id: number;
  categoryId: string;
  sortOrder: number;
  label: string;
  priceCents: number;
  quantity: number | null;
  endsAt: Date | null;
  /** Ingressos já vendidos ou reservados (pagamento em andamento) neste lote. */
  sold: number;
};

export type LotStatus = "current" | "upcoming" | "sold_out" | "ended";

/** Situação de uma categoria quanto aos lotes. Sem lotes cadastrados, vale o preço da categoria. */
export type CategoryLots = {
  lots: Lot[];
  current: Lot | null;
  next: Lot | null;
  /** Tem lotes, mas todos acabaram ou passaram da data: a categoria está esgotada. */
  exhausted: boolean;
};

type Row = {
  id: string | number;
  category_id: string;
  sort_order: number;
  label: string;
  price_cents: number;
  quantity: number | null;
  ends_at: Date | null;
  sold: number;
};

/** Lotes da festa atual com a contagem de vendidos (confirmados + reservas ainda válidas). */
export async function loadLots(sql: Sql | TxSql): Promise<Lot[]> {
  const rows = await sql<Row[]>`
    SELECT l.id, l.category_id, l.sort_order, l.label, l.price_cents, l.quantity, l.ends_at,
           (SELECT count(*)::int FROM purchases p
             WHERE p.lot_id = l.id
               AND (p.status = 'confirmed' OR (p.status = 'pending' AND p.expires_at > now()))) AS sold
    FROM ticket_lots l
    WHERE l.edition = current_edition()
    ORDER BY l.category_id, l.sort_order, l.id
  `;
  return rows.map((r) => ({
    id: Number(r.id),
    categoryId: r.category_id,
    sortOrder: r.sort_order,
    label: r.label,
    priceCents: r.price_cents,
    quantity: r.quantity,
    endsAt: r.ends_at,
    sold: r.sold,
  }));
}

export function lotStatus(lot: Lot, current: Lot | null, now = new Date()): LotStatus {
  if (current && lot.id === current.id) return "current";
  if (lot.quantity !== null && lot.sold >= lot.quantity) return "sold_out";
  if (lot.endsAt && lot.endsAt <= now) return "ended";
  return "upcoming";
}

function available(lot: Lot, extra: number, now: Date): boolean {
  if (lot.endsAt && lot.endsAt <= now) return false;
  return lot.quantity === null || lot.sold + extra < lot.quantity;
}

/** Lote atual e próximo de uma categoria. `taken` = ingressos já separados neste pedido, por lote. */
export function categoryLots(
  all: Lot[],
  categoryId: string,
  now = new Date(),
  taken: Map<number, number> = new Map(),
): CategoryLots {
  const lots = all.filter((l) => l.categoryId === categoryId).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  if (lots.length === 0) return { lots, current: null, next: null, exhausted: false };
  const idx = lots.findIndex((l) => available(l, taken.get(l.id) ?? 0, now));
  if (idx === -1) return { lots, current: null, next: null, exhausted: true };
  const next = lots.slice(idx + 1).find((l) => !(l.endsAt && l.endsAt <= now)) ?? null;
  return { lots, current: lots[idx], next, exhausted: false };
}

/**
 * Separa o lote de cada ingresso de um pedido, na ordem (o 3º ingresso pode cair no lote seguinte se
 * o lote atual só tinha 2). Retorna, para cada categoria pedida, o lote de cada ingresso (null = sem
 * lotes, vale o preço da categoria). Lança "sold_out" se uma categoria com lotes acabou.
 */
export function allocateLots(all: Lot[], categoryIds: string[], now = new Date()): (Lot | null)[] {
  const taken = new Map<number, number>();
  return categoryIds.map((categoryId) => {
    const info = categoryLots(all, categoryId, now, taken);
    if (info.lots.length === 0) return null;
    if (!info.current) {
      throw new PurchaseError("lot_sold_out", "Os ingressos desta categoria esgotaram.", 409);
    }
    taken.set(info.current.id, (taken.get(info.current.id) ?? 0) + 1);
    return info.current;
  });
}

// ---------------------------------------------------------------------------
// Painel
// ---------------------------------------------------------------------------

export type LotInput = {
  categoryId: string;
  label: string;
  priceCents: number;
  quantity: number | null;
  endsAt: Date | null;
};

function check(input: LotInput) {
  const label = input.label.trim();
  if (label.length < 1 || label.length > 40) throw new PurchaseError("validation", "Nome do lote inválido.", 400);
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0 || input.priceCents > 1_000_000) {
    throw new PurchaseError("validation", "Preço inválido.", 400);
  }
  if (input.quantity !== null && (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 100000)) {
    throw new PurchaseError("validation", "Quantidade inválida.", 400);
  }
  return label;
}

export async function addLot(sql: Sql, input: LotInput): Promise<number> {
  const label = check(input);
  const [cat] = await sql`SELECT id FROM ticket_categories WHERE id = ${input.categoryId}`;
  if (!cat) throw new PurchaseError("invalid_category", "Categoria inválida.", 400);
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO ticket_lots (category_id, sort_order, label, price_cents, quantity, ends_at)
    VALUES (
      ${input.categoryId},
      (SELECT coalesce(max(sort_order), 0) + 1 FROM ticket_lots WHERE edition = current_edition() AND category_id = ${input.categoryId}),
      ${label}, ${input.priceCents}, ${input.quantity}, ${input.endsAt}
    )
    RETURNING id
  `;
  return Number(row.id);
}

export async function updateLot(sql: Sql, id: number, input: Omit<LotInput, "categoryId">): Promise<void> {
  const label = check({ ...input, categoryId: "" });
  const rows = await sql`
    UPDATE ticket_lots SET label = ${label}, price_cents = ${input.priceCents}, quantity = ${input.quantity},
      ends_at = ${input.endsAt}
    WHERE id = ${id} AND edition = current_edition()
    RETURNING id
  `;
  if (!rows[0]) throw new PurchaseError("not_found", "Lote não encontrado.", 404);
}

/** Encerra o lote agora (o site passa para o próximo). */
export async function endLotNow(sql: Sql, id: number): Promise<void> {
  const rows = await sql`
    UPDATE ticket_lots SET ends_at = now() WHERE id = ${id} AND edition = current_edition() RETURNING id
  `;
  if (!rows[0]) throw new PurchaseError("not_found", "Lote não encontrado.", 404);
}

/** Apaga um lote que ainda não vendeu nada. */
export async function deleteLot(sql: Sql, id: number): Promise<void> {
  const [used] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM purchases WHERE lot_id = ${id}`;
  if (used.n > 0) {
    throw new PurchaseError(
      "lot_in_use",
      'Este lote já tem ingressos vendidos. Use "Encerrar agora" em vez de apagar.',
      409,
    );
  }
  const rows = await sql`DELETE FROM ticket_lots WHERE id = ${id} AND edition = current_edition() RETURNING id`;
  if (!rows[0]) throw new PurchaseError("not_found", "Lote não encontrado.", 404);
}

/** Move o lote uma posição para cima ou para baixo dentro da categoria. */
export async function moveLot(sql: Sql, id: number, dir: -1 | 1): Promise<void> {
  await sql.begin(async (tx) => {
    const [lot] = await tx<{ category_id: string; sort_order: number }[]>`
      SELECT category_id, sort_order FROM ticket_lots WHERE id = ${id} AND edition = current_edition() FOR UPDATE
    `;
    if (!lot) throw new PurchaseError("not_found", "Lote não encontrado.", 404);
    const [other] = await tx<{ id: string; sort_order: number }[]>`
      SELECT id, sort_order FROM ticket_lots
      WHERE edition = current_edition() AND category_id = ${lot.category_id}
        AND ${dir < 0 ? tx`sort_order < ${lot.sort_order}` : tx`sort_order > ${lot.sort_order}`}
      ORDER BY sort_order ${dir < 0 ? tx`DESC` : tx`ASC`} LIMIT 1
      FOR UPDATE
    `;
    if (!other) return;
    await tx`UPDATE ticket_lots SET sort_order = ${other.sort_order} WHERE id = ${id}`;
    await tx`UPDATE ticket_lots SET sort_order = ${lot.sort_order} WHERE id = ${other.id}`;
  });
}
