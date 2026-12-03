import { z } from "zod";
import { cleanSourceTag } from "@/lib/source";
import { FUNNEL_EVENTS, recordEvent } from "@/server/analytics";
import { getSql } from "@/server/db";
import { clientIp, isSameOrigin, readJson } from "@/server/http";
import { checkRateLimit, rateKey } from "@/server/rate-limit";

const schema = z.object({ e: z.enum(FUNNEL_EVENTS), s: z.string().max(40).optional() });

/** Conta um passo do funil de vendas. Responde sempre 204 (não atrapalha a navegação). */
export async function POST(request: Request) {
  const done = new Response(null, { status: 204 });
  if (!isSameOrigin(request)) return done;
  const ua = request.headers.get("user-agent") ?? "";
  if (/bot|crawl|spider|preview|facebookexternalhit|whatsapp/i.test(ua)) return done;
  const parsed = schema.safeParse(await readJson(request, 512).catch(() => null));
  if (!parsed.success) return done;
  const sql = getSql();
  if (!(await checkRateLimit(sql, rateKey("ev", clientIp(request)), 30, 600))) return done;
  await recordEvent(sql, parsed.data.e, cleanSourceTag(parsed.data.s) ?? "direto");
  return done;
}
