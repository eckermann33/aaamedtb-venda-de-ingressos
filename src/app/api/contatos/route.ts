import { z } from "zod";
import { addSignup } from "@/server/contacts";
import { getSql } from "@/server/db";
import { clientIp, errorResponse, isSameOrigin, json, readJson } from "@/server/http";
import { PurchaseError } from "@/server/purchases";
import { checkRateLimit, rateKey } from "@/server/rate-limit";

const schema = z.object({
  kind: z.enum(["waitlist", "notify"]),
  fullName: z.string().max(200),
  phone: z.string().max(30),
  categoryId: z.string().max(40).nullable().optional(),
  consent: z.boolean(),
});

/** Lista de espera / "me avise": a pessoa deixa nome e WhatsApp para a organização chamar. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Origem não permitida.", 403, "forbidden");
  const sql = getSql();
  if (!(await checkRateLimit(sql, rateKey("contato", clientIp(request)), 6, 600))) {
    return errorResponse("Muitas tentativas. Aguarde alguns minutos.", 429, "rate_limited");
  }
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Confira os dados.", 400, "validation");
  try {
    const r = await addSignup(sql, parsed.data);
    return json({ ok: true, created: r.created });
  } catch (err) {
    if (err instanceof PurchaseError) return errorResponse(err.message, err.httpStatus, err.code);
    throw err;
  }
}
