import type { Metadata } from "next";
import { Satin } from "@/components/site";
import { eventDateParts } from "@/lib/dates";
import { currentListAccess } from "@/server/auth";
import { getSql } from "@/server/db";
import { guardList } from "@/server/reports";
import { loadSettings } from "@/server/settings";
import GuardList from "./GuardList";
import ListaLogin from "./ListaLogin";

export const metadata: Metadata = { title: "Lista da portaria", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Lista só de consulta (ingressos aprovados + busca) para a segurança, com login próprio. */
export default async function GuardPage() {
  const sql = getSql();
  const access = await currentListAccess();
  if (!access) {
    const settings = await loadSettings(sql);
    return (
      <>
        <Satin />
        <main id="conteudo" className="login-wrap">
          <div className="card login-card">
            <img src="/images/invictus-logo.webp" alt="Invictus A.A.A.MED.TB" width={110} height={109} />
            <h1 className="admin-title" style={{ textAlign: "center" }}>
              Lista da portaria
            </h1>
            {settings.listCodeSet ? (
              <>
                <p className="admin-sub" style={{ textAlign: "center" }}>
                  Consulta dos ingressos aprovados. Use o código que a organização passou para a segurança.
                </p>
                <ListaLogin />
              </>
            ) : (
              <p className="admin-sub" style={{ textAlign: "center" }}>
                O acesso a esta lista não está ativo.
              </p>
            )}
          </div>
        </main>
      </>
    );
  }
  const [settings, rows] = await Promise.all([loadSettings(sql), guardList(sql)]);
  const date = eventDateParts(settings.event.date);
  return (
    <GuardList
      label={access.label}
      fromPanel={access.adminId !== null}
      eventName={settings.event.name}
      dateText={date ? date.short : ""}
      items={rows.map((r) => ({
        name: r.full_name,
        category: r.category_label,
        athletic: r.athletic,
        camarote: r.camarote,
        code: r.ticket_code,
        enteredAt: r.checked_in_at?.toISOString() ?? null,
        enteredBy: r.checked_in_by,
        blocked: r.blocked,
      }))}
    />
  );
}
