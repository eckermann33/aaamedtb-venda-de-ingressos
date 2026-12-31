"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconAlert,
  IconBan,
  IconCheck,
  IconCopy,
  IconExternal,
  IconHourglass,
  IconInfo,
  IconPix,
  IconRefresh,
  IconX,
} from "@/components/icons";
import { PixQr } from "@/components/PixQr";
import { TicketQr } from "@/components/TicketQr";
import type { ContactLink } from "@/lib/contact";
import type { EntryMode } from "@/lib/entry-code";
import { formatBRL } from "@/lib/money";
import type { PublicPurchase } from "@/server/purchases";

type Props = { initial: PublicPurchase; contacts: ContactLink[]; eventName: string; entryMode: EntryMode };

const WAITING = new Set(["preparing", "awaiting_payment", "payment_rejected"]);

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!target) return null;
  const ms = Math.max(0, new Date(target).getTime() - now);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return { ms, label: `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` };
}

export default function OrderStatus({ initial, contacts, eventName, entryMode }: Props) {
  // Modo QR Code: cada ingresso aprovado tem um QR para mostrar na portaria.
  const qr = entryMode === "qrcode";
  const inList = qr ? "seu ingresso não foi gerado" : "seu nome não entrou na lista";
  const [p, setP] = useState(initial);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const failures = useRef(0);
  const waiting = WAITING.has(p.state);
  const countdown = useCountdown(waiting ? p.expiresAt : null);
  // Volta para a compra com os mesmos nomes, categorias e celular já preenchidos.
  const redo = `/comprar?refazer=${p.id}`;

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/purchases/${p.id}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      failures.current = 0;
      setP(data.purchase);
    } catch {
      failures.current += 1;
    }
  }, [p.id]);

  // Consulta o servidor enquanto o pagamento está pendente (o estado oficial vem do banco).
  useEffect(() => {
    if (!waiting) return;
    const delay = Math.min(4000 * 2 ** Math.min(failures.current, 3), 30000);
    const t = setTimeout(refresh, delay);
    return () => clearTimeout(t);
  }, [p, waiting, refresh]);

  useEffect(() => {
    const onFocus = () => waiting && refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [waiting, refresh]);

  async function copyPix(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("Código copiado! Agora cole no app do seu banco.");
    } catch {
      setCopied("Não deu para copiar: segure no código acima e copie.");
    }
  }

  async function checkNow() {
    setChecking(true);
    await refresh();
    setChecking(false);
  }

  const summary = (
    <dl className="summary" style={{ textAlign: "left", marginTop: 8 }}>
      {p.tickets.length > 1 ? (
        p.tickets.map((t, i) => (
          <div key={i}>
            <dt>Ingresso {i + 1}</dt>
            <dd>
              {t.fullName} · {t.categoryLabel} · {formatBRL(t.ticketPriceCents)}
            </dd>
          </div>
        ))
      ) : (
        <>
          <div>
            <dt>{qr ? "Nome no ingresso" : "Nome na lista"}</dt>
            <dd>{p.fullName}</dd>
          </div>
          <div>
            <dt>Ingresso</dt>
            <dd>
              {p.categoryLabel} · {formatBRL(p.ticketPriceCents)}
            </dd>
          </div>
        </>
      )}
      {p.feeCents > 0 && (
        <div>
          <dt>Taxa de serviço{p.tickets.length > 1 ? ` (${p.tickets.length}×)` : ""}</dt>
          <dd>{formatBRL(p.feeCents)}</dd>
        </div>
      )}
      <div className="total">
        <dt>Total</dt>
        <dd>{formatBRL(p.amountCents)}</dd>
      </div>
    </dl>
  );

  const contact = contacts.length ? (
    <>
      Fale com a organização: <a href={contacts[0].href}>{contacts[0].label}</a>.
    </>
  ) : (
    <>Fale com a organização da Atlética.</>
  );

  let body: React.ReactNode;
  switch (p.state) {
    case "approved":
      body = (
        <>
          <div className="status-icon">
            <IconCheck size={44} />
          </div>
          <h1 className="status-title">Pagamento aprovado!</h1>
          {qr ? (
            <>
              <p className="status-text">
                {p.tickets.length > 1 ? "Seus ingressos estão prontos" : "Seu ingresso está pronto"}. Na portaria,
                mostre o <strong>QR Code</strong> e um <strong>documento oficial com foto</strong> com o mesmo nome do
                ingresso.
              </p>
              <div className="notice notice-warn" style={{ textAlign: "left" }}>
                <IconInfo size={20} />
                <span>
                  <strong>Tire um print desta tela</strong> ou salve o link de cada ingresso. Cada QR Code vale para uma
                  entrada só, então não compartilhe com quem não vai usar.
                </span>
              </div>
              <div className="entry-tickets">
                {p.tickets.map((t, i) =>
                  t.entryCode ? (
                    <div className="entry-ticket" key={t.entryCode}>
                      <h3>{t.fullName}</h3>
                      <span className="hint">
                        {t.categoryLabel}
                        {p.tickets.length > 1 && ` · ingresso ${i + 1} de ${p.tickets.length}`}
                      </span>
                      <TicketQr code={t.entryCode} />
                      <p style={{ margin: "12px 0 0" }}>
                        <Link href={`/ingresso/${t.entryCode}`} target="_blank">
                          Abrir só este ingresso{p.tickets.length > 1 ? " (para enviar a quem vai usar)" : ""} →
                        </Link>
                      </p>
                    </div>
                  ) : null,
                )}
              </div>
            </>
          ) : (
            <p className="status-text">
              Seu nome já está na <strong>lista oficial de entrada</strong> da {eventName}. Não precisa mostrar
              comprovante: na portaria, é só dizer seu nome e apresentar um documento oficial com foto.
            </p>
          )}
          {summary}
          <Link className="btn btn-ghost" href="/">
            Voltar para o evento
          </Link>
        </>
      );
      break;
    case "preparing":
      body = (
        <>
          <div className="status-icon wait">
            <IconHourglass size={40} />
          </div>
          <h1 className="status-title">Preparando pagamento…</h1>
          <p className="status-text">Só um instante.</p>
        </>
      );
      break;
    case "awaiting_payment":
    case "payment_rejected": {
      const pix = p.paymentMethod === "pix";
      const pixDead = pix && p.state === "payment_rejected";
      const after = qr
        ? "Assim que for aprovado, seu ingresso com QR Code aparece aqui. Se fechar esta página, volte por \"Meu pedido\" na página inicial."
        : "Assim que for aprovado, seu nome entra na lista automaticamente (pode até fechar esta página).";
      body = (
        <>
          {p.state === "payment_rejected" && (
            <div className="notice notice-danger" role="alert" style={{ marginBottom: 18, textAlign: "left" }}>
              <IconAlert size={20} />
              <span>
                <strong>O último pagamento não foi concluído</strong> (recusado, cancelado ou expirado). Nenhum valor
                foi cobrado.{" "}
                {pixDead
                  ? "Esse Pix não vale mais: refaça o pedido."
                  : "Você pode tentar de novo enquanto a reserva estiver válida."}
              </span>
            </div>
          )}
          <h1 className="status-title">
            {!pixDead && <span className="live-dot" aria-hidden />}
            {pixDead ? "Pix não concluído" : "Aguardando pagamento"}
          </h1>
          {p.pixCode ? (
            <div className="pix-box">
              <p className="status-text">
                No app do seu banco, escolha <strong>Pix copia e cola</strong> ou leia o QR Code.
              </p>
              <button type="button" className="btn btn-lg btn-block" onClick={() => copyPix(p.pixCode!)}>
                <IconCopy size={20} /> Copiar código Pix
              </button>
              {copied && (
                <p className="hint" role="status">
                  {copied}
                </p>
              )}
              <PixQr code={p.pixCode} />
              <div className="pix-code" aria-label="Código Pix copia e cola">
                {p.pixCode}
              </div>
              <p className="hint">
                Valor: <strong>{formatBRL(p.amountCents)}</strong>. {after}
              </p>
            </div>
          ) : (
            !pix && (
              <p className="status-text">Conclua o pagamento com cartão no ambiente seguro do Mercado Pago. {after}</p>
            )
          )}
          {pixDead && (
            <Link className="btn btn-lg" href={redo}>
              Refazer o pedido (já vem preenchido)
            </Link>
          )}
          {p.checkoutUrl && (
            <a className="btn btn-lg btn-block" href={p.checkoutUrl}>
              <IconExternal size={20} /> Ir para o Mercado Pago
            </a>
          )}
          {!pixDead && countdown && countdown.ms > 0 && (
            <p className="countdown" style={{ marginTop: 14 }}>
              Reserva válida por <strong>{countdown.label}</strong>
            </p>
          )}
          {summary}
          {!pixDead && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={checkNow} disabled={checking}>
              <IconRefresh size={16} /> {checking ? "Verificando…" : "Já paguei: verificar agora"}
            </button>
          )}
        </>
      );
      break;
    }
    case "rejected":
      body = (
        <>
          <div className="status-icon danger">
            <IconX size={44} />
          </div>
          <h1 className="status-title">Pagamento recusado</h1>
          <p className="status-text">
            O pagamento não foi aprovado e <strong>nenhum valor foi cobrado</strong>.{" "}
            {inList[0].toUpperCase() + inList.slice(1)}.
          </p>
          <Link className="btn btn-lg" href={redo}>
            Tentar de novo (já vem preenchido)
          </Link>
        </>
      );
      break;
    case "expired":
      body = (
        <>
          <div className="status-icon warn">
            <IconHourglass size={42} />
          </div>
          <h1 className="status-title">Pagamento expirado</h1>
          <p className="status-text">
            O prazo para pagar terminou e a reserva foi liberada. Nenhum valor foi cobrado. Se quiser, faça uma nova
            compra.
          </p>
          <Link className="btn btn-lg" href={redo}>
            Refazer o pedido (já vem preenchido)
          </Link>
        </>
      );
      break;
    case "cancelled":
      body = (
        <>
          <div className="status-icon warn">
            <IconBan size={42} />
          </div>
          <h1 className="status-title">Pagamento cancelado</h1>
          <p className="status-text">Este pagamento foi cancelado e {inList}.</p>
          <Link className="btn btn-lg" href={redo}>
            Refazer o pedido (já vem preenchido)
          </Link>
        </>
      );
      break;
    case "refunded":
      body = (
        <>
          <div className="status-icon warn">
            <IconRefresh size={40} />
          </div>
          <h1 className="status-title">Pagamento estornado</h1>
          <p className="status-text">
            O valor desta compra foi devolvido e o ingresso foi cancelado
            {qr ? " (o QR Code não vale mais)" : ". Seu nome não está mais na lista"}. {contact}
          </p>
        </>
      );
      break;
    case "attention":
      body = (
        <>
          <div className="status-icon warn">
            <IconInfo size={42} />
          </div>
          <h1 className="status-title">Pagamento em análise</h1>
          <p className="status-text">
            Recebemos o seu pagamento, mas ele precisa de uma verificação da organização (por exemplo, os ingressos
            esgotaram enquanto você pagava). Se não for possível confirmar, o valor será estornado. {contact}
          </p>
          {summary}
        </>
      );
      break;
    case "failed":
    default:
      body = (
        <>
          <div className="status-icon danger">
            <IconAlert size={42} />
          </div>
          <h1 className="status-title">Não foi possível iniciar o pagamento</h1>
          <p className="status-text">Nenhum valor foi cobrado. Tente novamente em instantes.</p>
          <Link className="btn btn-lg" href={redo}>
            Tentar de novo (já vem preenchido)
          </Link>
        </>
      );
  }

  return (
    <section className="card status-card" aria-live="polite">
      {p.paymentMethod === "pix" && waiting && (
        <span className="label" style={{ display: "inline-flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
          <IconPix size={14} /> Pagamento via Pix
        </span>
      )}
      {body}
    </section>
  );
}
