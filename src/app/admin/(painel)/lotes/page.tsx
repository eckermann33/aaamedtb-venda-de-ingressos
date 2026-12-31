import { formatDateTime } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getSql } from "@/server/db";
import { categoryLots, loadLots, lotStatus, type LotStatus } from "@/server/lots";
import { loadCategories } from "@/server/settings";
import { AddLotForm, LotRowActions } from "./LotForms";

export const dynamic = "force-dynamic";

const STATUS: Record<LotStatus, { label: string; cls: string }> = {
  current: { label: "À venda agora", cls: "badge-ok" },
  upcoming: { label: "Próximo", cls: "badge-wait" },
  sold_out: { label: "Esgotado", cls: "badge-muted" },
  ended: { label: "Encerrado", cls: "badge-muted" },
};

export default async function LotsPage() {
  const sql = getSql();
  const [categories, lots] = await Promise.all([loadCategories(sql, true), loadLots(sql)]);
  const now = new Date();

  return (
    <>
      <h1 className="admin-title">Lotes</h1>
      <p className="admin-sub">
        Cadastre os lotes de cada categoria (1º lote, 2º lote...). O site vende sempre o primeiro lote da lista que
        ainda tem ingresso e não passou da data, e vira sozinho para o próximo. Sem nenhum lote cadastrado, vale o preço
        da categoria em Configurações. Quando todos os lotes de uma categoria acabam, ela aparece como esgotada. Os
        lotes são desta festa: numa festa nova começa do zero. A taxa de serviço é somada por cima, como sempre.
      </p>

      {categories.length === 0 && <p className="hint">Nenhuma categoria ativa. Ative em Configurações.</p>}

      {categories.map((c) => {
        const info = categoryLots(lots, c.id, now);
        return (
          <div className="panel" key={c.id}>
            <h2>
              {c.label}{" "}
              {info.lots.length === 0 ? (
                <span className="badge badge-muted">Sem lotes · {formatBRL(c.priceCents)}</span>
              ) : info.exhausted ? (
                <span className="badge badge-bad">Esgotado</span>
              ) : (
                <span className="badge badge-ok">
                  {info.current!.label} · {formatBRL(info.current!.priceCents)}
                </span>
              )}
            </h2>
            {info.lots.length > 0 && (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Lote</th>
                      <th>Preço</th>
                      <th>Vendidos</th>
                      <th>Vira em</th>
                      <th>Situação</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {info.lots.map((l, i) => {
                      const st = STATUS[lotStatus(l, info.current, now)];
                      return (
                        <tr key={l.id}>
                          <td>{l.label}</td>
                          <td>{formatBRL(l.priceCents)}</td>
                          <td>
                            {l.sold}
                            {l.quantity !== null ? ` de ${l.quantity}` : ""}
                          </td>
                          <td>{l.endsAt ? formatDateTime(l.endsAt) : "—"}</td>
                          <td>
                            <span className={`badge ${st.cls}`}>{st.label}</span>
                          </td>
                          <td>
                            <LotRowActions
                              lot={{ ...l, endsAt: l.endsAt ? l.endsAt.toISOString() : null }}
                              first={i === 0}
                              last={i === info.lots.length - 1}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <details style={{ marginTop: 12 }}>
              <summary className="hint" style={{ cursor: "pointer" }}>
                Adicionar lote em {c.label}
              </summary>
              <div style={{ marginTop: 12 }}>
                <AddLotForm key={info.lots.length} categoryId={c.id} suggestion={`${info.lots.length + 1}º lote`} />
              </div>
            </details>
          </div>
        );
      })}
      <p className="hint">
        &quot;Vendidos&quot; conta os pagos e os que estão no meio do pagamento (reservados por alguns minutos).
        Ingressos manuais também contam no lote; cortesias da atlética não.
      </p>
    </>
  );
}
