import { formatBRL } from "@/lib/money";
import { sourceLabel } from "@/lib/source";
import { funnel } from "@/server/analytics";
import { salesCharts } from "@/server/charts";
import { getSql } from "@/server/db";
import { categoryLots, loadLots } from "@/server/lots";
import { loadCategories } from "@/server/settings";

export const dynamic = "force-dynamic";

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Barras horizontais (uma série só): rótulo à esquerda, valor escrito à direita. */
function HBars({ rows, max }: { rows: { label: string; value: number; text: string; tip?: string }[]; max: number }) {
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div className="hbar" key={r.label} tabIndex={0} data-tip={r.tip ?? `${r.label}: ${r.text}`}>
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track">
            <span
              className="hbar-fill"
              style={{ width: max > 0 ? `${Math.max((r.value / max) * 100, r.value ? 1 : 0)}%` : 0 }}
            />
          </span>
          <span className="hbar-value">{r.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Colunas verticais (uma série só) com dica ao passar o mouse ou tocar. */
function Columns({
  points,
  every,
}: {
  points: { key: string; label: string; value: number; tip: string }[];
  every: number;
}) {
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <div className="cols" role="img" aria-label="Gráfico de colunas; os valores estão na tabela abaixo.">
      <div className="cols-plot">
        {points.map((p) => (
          <span className="col" key={p.key} tabIndex={0} data-tip={p.tip}>
            <span className="col-fill" style={{ height: `${(p.value / max) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="cols-axis">
        {points.map((p, i) => (
          <span key={p.key}>{i % every === 0 ? p.label : ""}</span>
        ))}
      </div>
    </div>
  );
}

export default async function ChartsPage() {
  const sql = getSql();
  const [sales, fn, lots, categories] = await Promise.all([
    salesCharts(sql),
    funnel(sql),
    loadLots(sql),
    loadCategories(sql, true),
  ]);
  const total = sales.byCategory.reduce((n, c) => n + c.tickets, 0);
  const revenue = sales.byCategory.reduce((n, c) => n + c.revenueCents, 0);
  const best = [...sales.byDay].sort((a, b) => b.tickets - a.tickets)[0];
  const visits = fn.steps[0].count;
  const paid = fn.steps[fn.steps.length - 1].count;
  const lotCats = categories.map((c) => ({ c, info: categoryLots(lots, c.id) })).filter((x) => x.info.lots.length > 0);

  return (
    <>
      <h1 className="admin-title">Gráficos</h1>
      <p className="admin-sub">
        Ingressos pagos desta festa, sem a taxa e sem as cortesias da atlética. O funil e as origens contam visitas do
        site sem cookie e sem guardar nada de quem visitou (só um total por dia).
      </p>

      <div className="stats" style={{ marginTop: 0 }}>
        <div className="stat">
          <div className="k">Ingressos pagos</div>
          <div className="v neon">{total}</div>
          <div className="d">
            {sales.site} pelo site · {sales.manual} manuais
          </div>
        </div>
        <div className="stat">
          <div className="k">Valor (sem taxa)</div>
          <div className="v">{formatBRL(revenue)}</div>
          <div className="d">{total ? `média ${formatBRL(Math.round(revenue / total))} por ingresso` : "—"}</div>
        </div>
        <div className="stat">
          <div className="k">Melhor dia</div>
          <div className="v">{best && best.tickets ? dayLabel(best.day) : "—"}</div>
          <div className="d">{best && best.tickets ? `${best.tickets} ingressos` : "sem vendas ainda"}</div>
        </div>
        <div className="stat">
          <div className="k">Conversão do site</div>
          <div className="v">{pct(paid, visits)}</div>
          <div className="d">de quem entrou, pagou</div>
        </div>
      </div>

      <div className="panel">
        <h2>Vendas por dia</h2>
        {sales.byDay.length === 0 ? (
          <p className="hint">Sem vendas ainda.</p>
        ) : (
          <>
            <Columns
              every={Math.max(1, Math.ceil(sales.byDay.length / 10))}
              points={sales.byDay.map((d) => ({
                key: d.day,
                label: dayLabel(d.day),
                value: d.tickets,
                tip: `${dayLabel(d.day)}: ${d.tickets} ingresso${d.tickets === 1 ? "" : "s"} · ${formatBRL(d.revenueCents)}`,
              }))}
            />
            <details style={{ marginTop: 10 }}>
              <summary className="hint" style={{ cursor: "pointer" }}>
                Ver em tabela
              </summary>
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Dia</th>
                      <th>Ingressos</th>
                      <th>Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.byDay.map((d) => (
                      <tr key={d.day}>
                        <td>{dayLabel(d.day)}</td>
                        <td>{d.tickets}</td>
                        <td>{formatBRL(d.revenueCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Por categoria</h2>
        {sales.byCategory.length === 0 ? (
          <p className="hint">Sem vendas ainda.</p>
        ) : (
          <HBars
            max={Math.max(...sales.byCategory.map((c) => c.tickets))}
            rows={sales.byCategory.map((c) => ({
              label: c.label,
              value: c.tickets,
              text: `${c.tickets} · ${formatBRL(c.revenueCents)}`,
            }))}
          />
        )}
      </div>

      <div className="panel">
        <h2>Funil do site</h2>
        <p className="hint">
          Quantas pessoas chegaram em cada etapa da compra pelo site (desde que o contador foi ligado).
        </p>
        <HBars
          max={Math.max(...fn.steps.map((s) => s.count))}
          rows={fn.steps.map((s, i) => ({
            label: s.label,
            value: s.count,
            text: i === 0 ? String(s.count) : `${s.count} (${pct(s.count, fn.steps[i - 1].count)})`,
            tip:
              i === 0
                ? `${s.label}: ${s.count}`
                : `${s.label}: ${s.count} — ${pct(s.count, fn.steps[i - 1].count)} da etapa anterior`,
          }))}
        />
      </div>

      <div className="panel">
        <h2>De onde veio quem comprou</h2>
        <p className="hint">
          Para separar certinho, divulgue o link com a origem: <code>/?src=instagram</code>, <code>/?src=whatsapp</code>
          , <code>/?src=bio</code>, <code>/?src=grupo-med</code>... Quem chega sem isso é contado pelo site de onde veio
          (ou &quot;direto&quot;).
        </p>
        {fn.bySource.length === 0 ? (
          <p className="hint">Sem dados ainda.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Origem</th>
                  <th>Visitas</th>
                  <th>Pedidos</th>
                  <th>Pagaram</th>
                  <th>Conversão</th>
                </tr>
              </thead>
              <tbody>
                {fn.bySource.map((s) => (
                  <tr key={s.source}>
                    <td>{s.source === "sem-origem" ? "Sem origem (antes do contador)" : sourceLabel(s.source)}</td>
                    <td>{s.visits}</td>
                    <td>{s.orders}</td>
                    <td>{s.paid}</td>
                    <td>{pct(s.paid, s.visits)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Horário das compras</h2>
        <p className="hint">Em que hora do dia as pessoas mais compram: bom para escolher a hora de postar.</p>
        <Columns
          every={3}
          points={sales.byHour.map((h) => ({
            key: String(h.hour),
            label: `${h.hour}h`,
            value: h.tickets,
            tip: `${h.hour}h–${h.hour}h59: ${h.tickets} ingresso${h.tickets === 1 ? "" : "s"}`,
          }))}
        />
      </div>

      {lotCats.length > 0 && (
        <div className="panel">
          <h2>Lotes</h2>
          {lotCats.map(({ c, info }) => (
            <div key={c.id} style={{ marginBottom: 14 }}>
              <h3 style={{ margin: "0 0 6px", fontSize: "1rem" }}>{c.label}</h3>
              <HBars
                max={Math.max(...info.lots.map((l) => l.quantity ?? l.sold), 1)}
                rows={info.lots.map((l) => ({
                  label: l.label,
                  value: l.sold,
                  text: l.quantity ? `${l.sold}/${l.quantity}` : String(l.sold),
                }))}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
