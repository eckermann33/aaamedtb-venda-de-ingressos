import type { Metadata } from "next";
import Link from "next/link";
import { Satin, SiteFooter, SiteHeader } from "@/components/site";
import { getSql } from "@/server/db";
import { getPublicSettings } from "@/server/public";
import { MAX_TICKETS_PER_ORDER } from "@/config/event";
import { IconCalendar, IconPin } from "@/components/icons";
import { eventDateParts } from "@/lib/dates";
import { heroTitle } from "@/lib/event-display";
import { ContactSignup } from "@/components/ContactSignup";
import { Track } from "@/components/Track";
import { MyOrders } from "@/components/MyOrders";
import { isUuid } from "@/server/purchases";
import { reorderData } from "@/server/recovery";
import CheckoutForm from "./CheckoutForm";

export const metadata: Metadata = { title: "Comprar ingresso" };

export default async function BuyPage(props: PageProps<"/comprar">) {
  const sql = getSql();
  const s = await getPublicSettings(sql);
  const query = await props.searchParams;
  const preselected = typeof query.categoria === "string" ? query.categoria : null;
  // "Refazer pedido": link do WhatsApp/da página do pedido com os dados de um pedido que não foi pago.
  const redo = typeof query.refazer === "string" && isUuid(query.refazer) ? query.refazer : null;
  const initial = redo && s.canBuy ? await reorderData(sql, redo) : null;
  const buyable = s.categories.filter((c) => !c.exhausted);
  const title = heroTitle(s.event);
  const date = eventDateParts(s.event.date);

  return (
    <>
      <Satin />
      <SiteHeader cta={false} />
      <main id="conteudo" className="container">
        <div className="checkout">
          <div className="checkout-head">
            <span className="label">Ingresso oficial</span>
            <h1>
              {title.top && <span className="title-party">{title.top} </span>}
              <span className="title-brush">{title.main}</span>
            </h1>
            {/* Lembrete de qual festa é: data e local, logo abaixo do nome. */}
            {(date || s.event.venueName) && (
              <p className="checkout-meta">
                {date && (
                  <span>
                    <IconCalendar size={15} /> {date.short} · {date.weekday}
                    {s.event.startTime && <> · {s.event.startTime}</>}
                  </span>
                )}
                {s.event.venueName && (
                  <span>
                    <IconPin size={15} /> {s.event.venueName}
                  </span>
                )}
              </p>
            )}
            <MyOrders />
          </div>
          {s.canBuy && <Track event="checkout_view" />}
          {s.canBuy ? (
            <CheckoutForm
              initial={initial}
              categories={buyable.map((c) => ({
                id: c.id,
                label: c.label,
                priceCents: c.priceCents,
                description: c.description,
              }))}
              feeCents={s.serviceFeeCents}
              preselected={preselected}
              termsVersionId={s.termsVersionId}
              terms={s.terms}
              eventName={s.event.name}
              maxTickets={MAX_TICKETS_PER_ORDER}
              entryMode={s.entryMode}
              camaroteAtDoor={s.event.camarote.trim().length > 0}
            />
          ) : (
            <>
              <div className="card status-card">
                <h2 className="status-title">
                  {s.past ? "Essa festa já rolou" : s.soldOut ? "Ingressos esgotados" : "Vendas fechadas"}
                </h2>
                <p className="status-text">
                  {s.past
                    ? "Valeu demais pra quem colou! Deixa seu WhatsApp aqui embaixo que a gente te avisa da próxima."
                    : s.soldOut
                      ? "Todos os ingressos foram vendidos ou estão reservados no momento. Reservas não pagas expiram em até 35 minutos: tente de novo mais tarde ou entre na lista de espera."
                      : "As vendas online ainda não estão abertas. Deixa seu WhatsApp que a gente avisa quando abrir!"}
                </p>
                <Link className="btn btn-ghost" href="/">
                  Voltar para o evento
                </Link>
              </div>
              {s.soldOut && !s.past ? (
                <ContactSignup
                  kind="waitlist"
                  title="Lista de espera"
                  text="Se alguém desistir ou liberarem mais ingressos, a Atlética chama no WhatsApp na ordem da lista."
                  categories={s.categories.map((c) => ({ id: c.id, label: c.label }))}
                />
              ) : (
                <ContactSignup
                  kind="notify"
                  title={s.past ? "Me avise da próxima festa" : "Me avise quando abrir"}
                  text="Só nome e WhatsApp. Você recebe uma mensagem quando a venda abrir."
                />
              )}
            </>
          )}
        </div>
      </main>
      <SiteFooter event={s.event} />
    </>
  );
}
