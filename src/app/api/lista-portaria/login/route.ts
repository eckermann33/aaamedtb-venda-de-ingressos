import { cookies } from "next/headers";
import { z } from "zod";
import { audit } from "@/server/audit";
import { createDoorSession, listCookieName, verifyListCode } from "@/server/auth";
import { getSql } from "@/server/db";
import { env } from "@/server/env";
import { clientIp, errorResponse, isSameOrigin, json, readJson } from "@/server/http";
import { checkRateLimit, rateKey } from "@/server/rate-limit";

const schema = z.object({ name: z.string().trim().min(2).max(40), code: z.string().max(64) });

/** Entrada da segurança na lista de ingressos aprovados (sem acesso ao painel nem ao leitor de QR Code). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Origem não permitida.", 403, "forbidden");
  const parsed = schema.safeParse(await readJson(request).catch(() => null));
  if (!parsed.success) return errorResponse("Informe seu nome e o código da lista.", 400, "validation");

  const sql = getSql();
  if (!(await checkRateLimit(sql, rateKey("list-login", clientIp(request)), 10, 600))) {
    return errorResponse("Muitas tentativas. Aguarde 10 minutos.", 429, "rate_limited");
  }
  if (!(await verifyListCode(sql, parsed.data.code))) {
    await audit(sql, null, "list_login_failed", {});
    return errorResponse("Código da lista incorreto.", 401, "invalid_code");
  }
  const session = await createDoorSession(sql, parsed.data.name, "list");
  await audit(sql, null, "list_login", { label: parsed.data.name });

  const store = await cookies();
  store.set(listCookieName(), session.token, {
    httpOnly: true,
    secure: env.isSecure,
    sameSite: "strict",
    path: "/",
    expires: session.expires,
  });
  return json({ ok: true });
}
