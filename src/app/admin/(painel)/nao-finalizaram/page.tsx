import { formatPhone } from "@/lib/contact";
import { formatDateTime } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { firstName, whatsappLink } from "@/lib/whatsapp";
import { getSql } from "@/server/db";
import { env } from "@/server/env";
import { abandonedOrders } from "@/server/recovery";
import { loadSettings } from "@/server/settings";
import { ContactedToggle } from "./RecoveryActions";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  pending: "Não pagou",
  expired: "Prazo acabou",
  rejected: "Pagamento recusado",
  cancelled: "Cancelado",
  failed: "Erro no pagamento",
};

export default async function AbandonedPage() {
  const sql = getSql();
  const [list, settings] = await Promise.all([abandonedOrders(sql), loadSettings(sql)]);
  const open = list.filter((a) => !a.contactedAt);
  const lost = list.filter((a) => !a.inProgress).reduce((n, a) => n + a.amountCents, 0);

  function message(a: (typeof list)[number]) {
    const link = `${env.appUrl}/comprar?refazer=${a.id}`;
    return (
      `Oi, ${firstName(a.names[0])}! Aqui é da Atlética Invictus. Vi que você começou a comprar ` +
      `${a.names.length > 1 ? `${a.names.length} ingressos` : "o ingresso"} da ${settings.event.name} mas o pagamento ` +
      `não foi concluído. Ainda dá tempo! É só abrir este link que já vem tudo preenchido: ${link}\n` +
      `Se deu algum problema, me fala aqui que a gente resolve.`
    );
  }

  return (
    <>
      <h1 className="admin-title">Não finalizaram</h1>
      <p className="admin-sub">
        Quem começou a compra pelo site desta festa e não pagou (e não tem nenhum ingresso confirmado). O botão do
        WhatsApp abre a conversa com uma mensagem pronta e um link que já traz os nomes e a categoria preenchidos.
        Depois de chamar, marque como chamado para não mandar duas vezes.
      </p>

      <div className="stats" style={{ marginTop: 0 }}>
        <div className="stat">
          <div className="k">Pessoas</div>
          <div className="v">{list.length}</div>
          <div className="d">que não terminaram</div>
        </div>
        <div className="stat">
          <div className="k">Falta chamar</div>
          <div className="v neon">{open.length}</div>
          <div className="d">ainda não chamadas</div>
        </div>
        <div className="stat">
          <div className="k">Valor parado</div>
          <div className="v">{formatBRL(lost)}</div>
          <div className="d">em pedidos que não pagaram</div>
        </div>
      </div>

      <div className="panel">
        {list.length === 0 ? (
          <p className="hint">
            Ninguém por aqui. Todo mundo que começou a compra pagou (ou ainda não começou ninguém).
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Nome(s)</th>
                  <th>Celular</th>
                  <th>Ingressos</th>
                  <th>Valor</th>
                  <th>Situação</th>
                  <th>Quando</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {a.names.join(", ")}
                      {a.attempts > 1 && <span className="hint"> · tentou {a.attempts}x</span>}
                    </td>
                    <td>{formatPhone(a.phone)}</td>
                    <td>{a.categories.join(", ")}</td>
                    <td>{formatBRL(a.amountCents)}</td>
                    <td>
                      {a.inProgress ? (
                        <span className="badge badge-wait">Pagando agora</span>
                      ) : (
                        <span className="badge badge-muted">{STATUS[a.status] ?? a.status}</span>
                      )}
                      {a.contactedAt && (
                        <span className="badge badge-ok" style={{ marginLeft: 6 }}>
                          Chamado {formatDateTime(a.contactedAt)}
                        </span>
                      )}
                    </td>
                    <td>{formatDateTime(a.createdAt)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <a
                        className="btn btn-sm"
                        href={whatsappLink(a.phone, message(a))}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp
                      </a>{" "}
                      <ContactedToggle id={a.id} contacted={!!a.contactedAt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint" style={{ marginTop: 12 }}>
          &quot;Pagando agora&quot; = a pessoa ainda está dentro do prazo de pagamento; espere um pouco antes de chamar.
        </p>
      </div>
    </>
  );
}
