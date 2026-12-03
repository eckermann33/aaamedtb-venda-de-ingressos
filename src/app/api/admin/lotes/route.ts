import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdminApi } from "@/server/auth";
import { getSql } from "@/server/db";
import { errorResponse, json, readJson } from "@/server/http";
import { addLot, deleteLot, endLotNow, moveLot, updateLot } from "@/server/lots";
import { PurchaseError } from "@/server/purchases";

const fields = {
  label: z.string().max(40),
  priceCents: z.number().int(),
  quantity: z.number().int().nullable(),
  // Data/hora de virada; o painel manda em ISO (com fuso). Vazio = sem data.
  endsAt: z.string().max(40).nullable(),
};

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), categoryId: z.string().regex(/^[a-z0-9-]{2,32}$/), ...fields }),
  z.object({ action: z.literal("update"), id: z.number().int().positive(), ...fields }),
  z.object({ action: z.literal("end"), id: z.number().int().positive() }),
  z.object({ action: z.literal("delete"), id: z.number().int().positive() }),
  z.object({ action: z.literal("move"), id: z.number().int().positive(), dir: z.union([z.literal(-1), z.literal(1)]) }),
]);

function parseDate(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new PurchaseError("validation", "Data de virada inválida.", 400);
  return d;
}

/** Cadastro dos lotes da festa atual. */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Confira os dados do lote.", 400, "validation");
  const sql = getSql();
  const d = parsed.data;
  try {
    if (d.action === "add") {
      const id = await addLot(sql, { ...d, endsAt: parseDate(d.endsAt) });
      await audit(sql, admin.id, "lot_add", { id, category: d.categoryId, label: d.label, priceCents: d.priceCents });
      return json({ ok: true, id });
    }
    if (d.action === "update") {
      await updateLot(sql, d.id, { ...d, endsAt: parseDate(d.endsAt) });
      await audit(sql, admin.id, "lot_update", {
        id: d.id,
        label: d.label,
        priceCents: d.priceCents,
        quantity: d.quantity,
      });
    } else if (d.action === "end") {
      await endLotNow(sql, d.id);
      await audit(sql, admin.id, "lot_end", { id: d.id });
    } else if (d.action === "delete") {
      await deleteLot(sql, d.id);
      await audit(sql, admin.id, "lot_delete", { id: d.id });
    } else {
      await moveLot(sql, d.id, d.dir);
    }
    return json({ ok: true });
  } catch (err) {
    if (err instanceof PurchaseError) return errorResponse(err.message, err.httpStatus, err.code);
    throw err;
  }
}
