import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdminApi } from "@/server/auth";
import { setListCode } from "@/server/checkin";
import { getSql } from "@/server/db";
import { errorResponse, json, readJson } from "@/server/http";
import { PurchaseError } from "@/server/purchases";

// Código vazio ou nulo desativa o acesso.
const schema = z.object({ code: z.string().max(64).nullable().optional() });

/** Define, troca ou desativa o código de acesso só da lista (segurança). */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Confira os dados.", 400, "validation");
  const sql = getSql();
  try {
    const { active } = await setListCode(sql, parsed.data.code);
    // O código em si nunca vai para a auditoria.
    await audit(sql, admin.id, "list_access", { active });
    return json({ ok: true, active });
  } catch (err) {
    if (err instanceof PurchaseError) return errorResponse(err.message, err.httpStatus, err.code);
    throw err;
  }
}
