import { z } from "zod";
import { audit } from "@/server/audit";
import { requireListApi } from "@/server/auth";
import { getSql } from "@/server/db";
import { errorResponse, json, readJson } from "@/server/http";
import { guardSetEntered } from "@/server/reports";

const schema = z.object({ code: z.string().trim().min(4).max(40), entered: z.boolean() });

/** A segurança marca na lista quem já entrou (ou desfaz uma marcação feita por engano). */
export async function POST(request: Request) {
  const access = await requireListApi(request);
  if (access instanceof Response) return access;
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Confira os dados.", 400, "validation");
  const sql = getSql();
  const result = await guardSetEntered(sql, parsed.data.code, parsed.data.entered, `Lista (${access.label})`);
  if (!result) return errorResponse("Ingresso não encontrado na lista desta festa.", 404, "not_found");
  await audit(sql, access.adminId, parsed.data.entered ? "list_checkin" : "list_checkin_undo", {
    ticketCode: parsed.data.code,
    by: access.label,
  });
  return json({
    ok: true,
    checkedInAt: result.checkedInAt?.toISOString() ?? null,
    checkedInBy: result.checkedInBy,
  });
}
