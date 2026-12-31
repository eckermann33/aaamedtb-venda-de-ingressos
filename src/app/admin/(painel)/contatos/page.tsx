import Link from "next/link";
import { formatPhone } from "@/lib/contact";
import { formatDateTime } from "@/lib/dates";
import { firstName, whatsappLink } from "@/lib/whatsapp";
import { listSignups, type ContactKind } from "@/server/contacts";
import { getSql } from "@/server/db";
import { env } from "@/server/env";
import { loadSettings } from "@/server/settings";
import { ContactRowActions } from "./ContactActions";

export const dynamic = "force-dynamic";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const kind: ContactKind = (await searchParams).tipo === "proxima" ? "notify" : "waitlist";
  const sql = getSql();
  const [list, settings] = await Promise.all([listSignups(sql, kind), loadSettings(sql)]);
  const labels = new Map(settings.categories.map((c) => [c.id, c.label]));
  const pending = list.filter((c) => !c.contactedAt && !c.hasTicket).length;

  function message(name: string) {
    const hi = `Oi, ${firstName(name)}! Aqui é da Atlética Invictus.`;
    return kind === "waitlist"
      ? `${hi} Você entrou na lista de espera da ${settings.event.name} e abriu vaga! Garante o seu aqui: ${env.appUrl}/comprar`
      : `${hi} Você pediu para avisar: as vendas da ${settings.event.name} abriram! Garante o seu aqui: ${env.appUrl}/comprar`;
  }

  return (
    <>
      <h1 className="admin-title">Contatos</h1>
      <p className="admin-sub">
        Pessoas que deixaram nome e WhatsApp no site, aceitando receber mensagem. <strong>Lista de espera</strong>:
        quando os ingressos esgotam, aparece no site o botão para entrar na fila; se abrir vaga (alguém cancelou,
        liberaram mais ingressos), chame na ordem. <strong>Próxima festa</strong>: quem pediu para ser avisado quando
        abrir a venda (aparece quando as vendas estão fechadas ou a festa já passou).
      </p>

      <nav className="admin-nav" aria-label="Tipo de contato" style={{ marginBottom: 16 }}>
        <Link href="/admin/contatos" aria-current={kind === "waitlist" ? "page" : undefined}>
          Lista de espera
        </Link>
        <Link href="/admin/contatos?tipo=proxima" aria-current={kind === "notify" ? "page" : undefined}>
          Próxima festa
        </Link>
      </nav>

      <div className="panel" style={{ marginTop: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <h2>
            {kind === "waitlist" ? "Lista de espera desta festa" : "Avisar na próxima festa"} ({list.length}) ·{" "}
            {pending} para avisar
          </h2>
          {list.length > 0 && (
            <a className="btn btn-ghost btn-sm" href={`/api/admin/contatos/export?kind=${kind}`}>
              Baixar planilha
            </a>
          )}
        </div>
        {list.length === 0 ? (
          <p className="hint">Ninguém ainda.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {kind === "waitlist" && <th>#</th>}
                  <th>Nome</th>
                  <th>Celular</th>
                  {kind === "waitlist" && <th>Categoria</th>}
                  <th>Cadastro</th>
                  <th>Situação</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((c, i) => (
                  <tr key={c.id}>
                    {kind === "waitlist" && <td>{i + 1}</td>}
                    <td>{c.fullName}</td>
                    <td>{formatPhone(c.phone)}</td>
                    {kind === "waitlist" && <td>{c.categoryId ? (labels.get(c.categoryId) ?? c.categoryId) : "—"}</td>}
                    <td>{formatDateTime(c.createdAt)}</td>
                    <td>
                      {c.hasTicket ? (
                        <span className="badge badge-ok">Já comprou</span>
                      ) : c.contactedAt ? (
                        <span className="badge badge-muted">Avisado {formatDateTime(c.contactedAt)}</span>
                      ) : (
                        <span className="badge badge-wait">Falta avisar</span>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <a
                        className="btn btn-sm"
                        href={whatsappLink(c.phone, message(c.fullName))}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp
                      </a>{" "}
                      <ContactRowActions id={c.id} contacted={!!c.contactedAt} name={c.fullName} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
