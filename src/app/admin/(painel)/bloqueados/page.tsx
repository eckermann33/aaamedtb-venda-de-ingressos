import { formatPhone } from "@/lib/contact";
import { formatDateTime } from "@/lib/dates";
import { blockedTickets, listBlocked } from "@/server/blocklist";
import { getSql } from "@/server/db";
import { AddBlockForm, UnblockButton } from "./BlockForms";

export const dynamic = "force-dynamic";

export default async function BlockedPage() {
  const sql = getSql();
  const [people, tickets] = await Promise.all([listBlocked(sql), blockedTickets(sql)]);
  return (
    <>
      <h1 className="admin-title">Bloqueados</h1>
      <p className="admin-sub">
        Quem está aqui não consegue comprar pelo site (nem em nome de outra pessoa com o mesmo celular) e não pode ser
        lançado como ingresso manual. Para a pessoa aparece só &quot;Não foi possível concluir esta compra, fale com a
        organização&quot;: o site não conta que ela foi bloqueada. Na lista da segurança, um ingresso com nome bloqueado
        aparece marcado em vermelho.
      </p>

      {tickets.length > 0 && (
        <div className="panel" style={{ borderColor: "#ff5a6a" }}>
          <h2>Atenção: bloqueados com ingresso nesta festa</h2>
          <p className="hint">
            Ingressos confirmados que batem com alguém da lista (por exemplo, comprados antes do bloqueio). Se quiser,
            remova pelo painel em Compras.
          </p>
          <ul>
            {tickets.map((t) => (
              <li key={t.ticketCode}>
                <strong>{t.name}</strong> · {t.category} · <span className="code">{t.ticketCode}</span>
                {t.reason ? ` · ${t.reason}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="panel" style={{ marginTop: tickets.length ? undefined : 0 }}>
        <h2>Bloquear alguém</h2>
        <AddBlockForm />
      </div>

      <div className="panel">
        <h2>Lista de bloqueio ({people.length})</h2>
        {people.length === 0 ? (
          <p className="hint">Ninguém bloqueado.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Celular</th>
                  <th>Motivo</th>
                  <th>Desde</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td>{p.fullName ?? "—"}</td>
                    <td>{p.phone ? formatPhone(p.phone) : "—"}</td>
                    <td>{p.reason ?? "—"}</td>
                    <td>{formatDateTime(p.createdAt)}</td>
                    <td>
                      <UnblockButton id={p.id} label={p.fullName ?? (p.phone ? formatPhone(p.phone) : "esta pessoa")} />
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
