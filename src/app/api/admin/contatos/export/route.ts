import { formatPhone } from "@/lib/contact";
import { formatDateTime } from "@/lib/dates";
import { audit } from "@/server/audit";
import { requireAdminApi } from "@/server/auth";
import { listSignups } from "@/server/contacts";
import { getSql } from "@/server/db";

function cell(v: string): string {
  // Evita fórmulas no Excel (=, +, -, @) e escapa aspas.
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Planilha (CSV) da lista de espera ou do "me avise". */
export async function GET(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const kind = new URL(request.url).searchParams.get("kind") === "notify" ? "notify" : "waitlist";
  const sql = getSql();
  const rows = await listSignups(sql, kind);
  await audit(sql, admin.id, "contact_export", { kind, rows: rows.length });
  const lines = [
    ["Nome", "Celular/WhatsApp", "Categoria", "Cadastrado em", "Avisado em", "Já tem ingresso"].map(cell).join(";"),
    ...rows.map((r) =>
      [
        r.fullName,
        formatPhone(r.phone),
        r.categoryId ?? "",
        formatDateTime(r.createdAt),
        r.contactedAt ? formatDateTime(r.contactedAt) : "",
        r.hasTicket ? "sim" : "não",
      ]
        .map(cell)
        .join(";"),
    ),
  ];
  const name = kind === "waitlist" ? "lista-de-espera" : "me-avise";
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="invictus-${name}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
