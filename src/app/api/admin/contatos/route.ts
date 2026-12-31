import { z } from "zod";
import { audit } from "@/server/audit";
import { requireAdminApi } from "@/server/auth";
import { deleteSignup, markSignupContacted } from "@/server/contacts";
import { getSql } from "@/server/db";
import { errorResponse, json, readJson } from "@/server/http";

const schema = z.object({
  action: z.enum(["contacted", "uncontacted", "delete"]),
  id: z.number().int().positive(),
});

/** Marca como avisado, desmarca ou apaga um contato da lista de espera / "me avise". */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Confira os dados.", 400, "validation");
  const sql = getSql();
  const { action, id } = parsed.data;
  const ok =
    action === "delete" ? await deleteSignup(sql, id) : await markSignupContacted(sql, id, action === "contacted");
  if (!ok) return errorResponse("Contato não encontrado.", 404, "not_found");
  if (action === "delete") await audit(sql, admin.id, "contact_delete", { id });
  return json({ ok: true });
}
