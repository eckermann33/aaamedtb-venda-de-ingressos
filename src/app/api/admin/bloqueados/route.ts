import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdminApi } from "@/server/auth";
import { addBlocked, removeBlocked } from "@/server/blocklist";
import { getSql } from "@/server/db";
import { errorResponse, json, readJson } from "@/server/http";
import { PurchaseError } from "@/server/purchases";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    fullName: z.string().max(120).nullable().optional(),
    phone: z.string().max(30).nullable().optional(),
    reason: z.string().max(200).nullable().optional(),
  }),
  z.object({ action: z.literal("remove"), id: z.number().int().positive() }),
]);

/** Adiciona ou tira alguém da lista de bloqueio. */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Confira os dados.", 400, "validation");
  const sql = getSql();
  try {
    if (parsed.data.action === "add") {
      const person = await addBlocked(sql, parsed.data, admin.id);
      await audit(sql, admin.id, "block_add", {
        id: person.id,
        name: person.fullName,
        hasPhone: Boolean(person.phone),
      });
      return json({ ok: true, id: person.id });
    }
    if (!(await removeBlocked(sql, parsed.data.id))) return errorResponse("Já não estava na lista.", 404, "not_found");
    await audit(sql, admin.id, "block_remove", { id: parsed.data.id });
    return json({ ok: true });
  } catch (err) {
    if (err instanceof PurchaseError) return errorResponse(err.message, err.httpStatus, err.code);
    throw err;
  }
}
