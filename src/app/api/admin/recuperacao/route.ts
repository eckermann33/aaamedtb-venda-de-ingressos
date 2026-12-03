import { z } from "zod";
import { requireAdminApi } from "@/server/auth";
import { getSql } from "@/server/db";
import { errorResponse, json, readJson } from "@/server/http";
import { isUuid } from "@/server/purchases";
import { markRecoveryContacted } from "@/server/recovery";

const schema = z.object({ id: z.string(), contacted: z.boolean() });

/** Marca (ou desmarca) que a organização já chamou no WhatsApp quem não terminou a compra. */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success || !isUuid(parsed.data.id)) return errorResponse("Confira os dados.", 400, "validation");
  if (!(await markRecoveryContacted(getSql(), parsed.data.id, parsed.data.contacted))) {
    return errorResponse("Pedido não encontrado.", 404, "not_found");
  }
  return json({ ok: true });
}
