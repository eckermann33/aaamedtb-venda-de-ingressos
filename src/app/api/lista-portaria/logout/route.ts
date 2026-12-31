import { cookies } from "next/headers";
import { destroyDoorSession, listCookieName } from "@/server/auth";
import { getSql } from "@/server/db";
import { errorResponse, isSameOrigin, json } from "@/server/http";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return errorResponse("Origem não permitida.", 403, "forbidden");
  const store = await cookies();
  const token = store.get(listCookieName())?.value;
  if (token) await destroyDoorSession(getSql(), token);
  store.delete(listCookieName());
  return json({ ok: true });
}
