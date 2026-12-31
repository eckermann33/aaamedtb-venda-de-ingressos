import Image from "next/image";
import Link from "next/link";
import { Countdown } from "@/components/Countdown";
import { Crown, IconBan, IconCalendar, IconCheck, IconClock, IconId, IconInfo, IconPin } from "@/components/icons";
import { PendingText, Satin, SiteFooter, SiteHeader } from "@/components/site";
import { ContactSignup } from "@/components/ContactSignup";
import { MyOrders } from "@/components/MyOrders";
import { Track } from "@/components/Track";
import { eventDateParts, formatDateTime } from "@/lib/dates";
import { heroTitle, posterOf } from "@/lib/event-display";
import { mapsHref } from "@/lib/maps";
import { formatBRL } from "@/lib/money";
import { getSql } from "@/server/db";
import { eventArt } from "@/server/event-art";
import { listAlbums } from "@/server/gallery";
import { getPublicSettings } from "@/server/public";

function SalesStatus({ salesOpen, soldOut, past }: { salesOpen: boolean; soldOut: boolean; past: boolean }) {
  if (past) return <>Essa festa já rolou</>;
  if (soldOut) return <>Ingressos esgotados</>;
  if (!salesOpen) return <>Vendas em breve</>;
  return <>Vendas indisponíveis no momento</>;
}

export default async function EventPage() {
  const [s, albums] = await Promise.all([getPublicSettings(getSql()), listAlbums(getSql())]);
  const preview = albums.flatMap((a) => a.photos).slice(0, 6);
  const e = s.event;
  const date = eventDateParts(e.date);
  const fee = s.serviceFeeCents;
  // Camarote vendido pelo site quando existe uma categoria ativa "camarote" (criada no painel).
  const camaroteCategory = s.categories.find((c) => c.id === "camarote") ?? null;
  const camaroteOnline = camaroteCategory !== null;
  const qr = s.entryMode === "qrcode";
  const title = heroTitle(e);
  const poster = posterOf(e);
  const tickets = s.categories.filter((c) => c.id !== "camarote");
  const showCamarote = camaroteOnline || e.camarote.trim().length > 0;
  const time = e.startTime ? (e.endTime ? `${e.startTime} às ${e.endTime}` : `A partir das ${e.startTime}`) : null;
  const art = eventArt(e);
  const mapLink = mapsHref(e);
  // "Open chop · Beer pong · DJ HS" vira três etiquetas; uma frase sem "·" continua como frase.
  const tags = e.tagline.split(/\s*[·•|]\s*/).filter(Boolean);
  // Contagem regressiva até o início (horário de Brasília). Sem horário definido, conta até o dia da festa.
  const startsAt = date
    ? `${e.date}T${/^\d{2}:\d{2}$/.test(e.startTime ?? "") ? e.startTime : "00:00"}:00-03:00`
    : null;
  const upcoming = startsAt !== null && new Date(startsAt).getTime() > Date.now();
  // Faixa animada logo abaixo do topo: só informações reais da festa.
  const ticker = [
    ...(tags.length > 1 ? tags : [e.name]),
    date ? `${date.day} ${date.monthShort}` : null,
    e.venueName,
  ].filter((t): t is string => Boolean(t && t.trim()));

  return (
    <>
      <Satin />
      <SiteHeader cta={s.canBuy} />
      <main id="conteudo" className={s.canBuy ? "has-mobile-buy" : undefined}>
        <Track event="visit" />
        {/* TOPO ----------------------------------------------------------- */}
        <section className="hero">
          {art.banner && (
            <div className="hero-bg" aria-hidden>
              {/* A faixa do banner ocupa a largura inteira da tela (ver .hero-bg no site.css). */}
              <Image src={art.banner} alt="" fill preload sizes="100vw" />
            </div>
          )}
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="hero-kicker">
                <img src="/images/invictus-badge.webp" alt="" width={56} height={56} />
                <span>{e.organizerShort} apresenta</span>
              </p>
              <h1 className="hero-title">
                {title.top && (
                  <span className="title-wrap">
                    <span className="title-party">{title.top}</span>
                    <Crown className="crown" />
                  </span>
                )}{" "}
                <span className="title-brush">{title.main}</span>
              </h1>
              {tags.length > 1 ? (
                <ul className="hero-tags" aria-label="Atrações">
                  {tags.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              ) : (
                <p className="hand">{e.tagline}</p>
              )}

              <div className="hero-when">
                {date && (
                  <span className="date-block" aria-hidden>
                    <b>{date.day}</b>
                    <i>{date.monthShort}</i>
                  </span>
                )}
                <p>
                  <strong>
                    {date ? `${date.weekday}, ${date.long}` : <PendingText value={null} fallback="Data a confirmar" />}
                  </strong>
                  <span>
                    <IconPin size={15} />{" "}
                    {mapLink && e.venueName ? (
                      <a href={mapLink} target="_blank" rel="noopener noreferrer" className="venue-link">
                        {e.venueName}
                      </a>
                    ) : (
                      <PendingText value={e.venueName} fallback="Local a confirmar" />
                    )}
                    {e.startTime && <> · {e.startTime}</>}
                  </span>
                </p>
              </div>

              <div className="hero-cta">
                {s.canBuy ? (
                  <>
                    <Link href="/comprar" className="btn btn-lg">
                      Garantir meu ingresso
                    </Link>
                    {s.minPriceCents !== null && (
                      <span className="price-hint">
                        A partir de <strong>{formatBRL(s.minPriceCents)}</strong>
                        {fee > 0 && <> + {formatBRL(fee)} de taxa por ingresso</>} · Pix ou cartão
                      </span>
                    )}
                  </>
                ) : (
                  <span className="btn btn-lg" aria-disabled="true">
                    <SalesStatus salesOpen={s.salesOpen} soldOut={s.soldOut} past={s.past} />
                  </span>
                )}
                {!s.canBuy && (
                  <a href="#avise" className="btn btn-ghost">
                    {s.past ? "Me avise da próxima" : s.soldOut ? "Entrar na lista de espera" : "Me avise quando abrir"}
                  </a>
                )}
              </div>

              <MyOrders />

              {upcoming && startsAt && <Countdown target={startsAt} />}

              <p className="partners">
                <span className="label">Em parceria com</span>
                <span className="partners-row">
                  {e.partner && (
                    <>
                      <span className="script">{e.partner}</span>
                      <span className="x" aria-label="e">
                        ×
                      </span>
                    </>
                  )}
                  <span>Invictus</span>
                </span>
              </p>
            </div>

            {poster && (
              <div className="hero-poster">
                <div className="poster-frame">
                  <img src={poster} alt={`Cartaz oficial da ${e.name}`} />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* FAIXA ANIMADA (decorativa: repete o que já está escrito acima) ---- */}
        <div className="marquee" aria-hidden>
          <div className="marquee-track">
            {[0, 1].map((half) => (
              <ul key={half}>
                {[0, 1, 2].flatMap((round) =>
                  ticker.map((t, i) => (
                    <li key={`${round}-${i}`}>
                      {t}
                      <Crown className="marquee-sep" />
                    </li>
                  )),
                )}
              </ul>
            ))}
          </div>
        </div>

        {/* INFORMAÇÕES RÁPIDAS ---------------------------------------------- */}
        <section className="container" aria-label="Informações da festa">
          <dl className="facts">
            <div className="fact">
              <dt className="label">
                <IconCalendar size={14} /> Data
              </dt>
              <dd>
                <div className="value">{date ? date.short : <PendingText value={null} />}</div>
                {date && <div className="sub">{date.weekday}</div>}
              </dd>
            </div>
            <div className="fact">
              <dt className="label">
                <IconClock size={14} /> Horário
              </dt>
              <dd>
                <div className="value">
                  <PendingText value={time} />
                </div>
              </dd>
            </div>
            <div className="fact">
              <dt className="label">
                <IconPin size={14} /> Local
              </dt>
              <dd>
                <div className="value">
                  <PendingText value={e.venueName} />
                </div>
                {e.venueAddress && <div className="sub">{e.venueAddress}</div>}
                {mapLink && (
                  <a className="btn btn-ghost btn-sm map-link" href={mapLink} target="_blank" rel="noopener noreferrer">
                    <IconPin size={14} /> Abrir no mapa
                  </a>
                )}
              </dd>
            </div>
            <div className="fact">
              <dt className="label">
                <IconId size={14} /> Classificação
              </dt>
              <dd>
                <div className="value">18+</div>
                <div className="sub">Documento com foto</div>
              </dd>
            </div>
          </dl>
        </section>

        {/* INGRESSOS ------------------------------------------------------ */}
        <section className="section" id="ingressos" aria-labelledby="t-ingressos">
          <div className="container">
            <span className="label">Lote atual</span>
            <h2 className="section-title" id="t-ingressos">
              Ingressos <em>online</em>
            </h2>
            {s.past && (
              <div className="notice" style={{ marginTop: 8 }}>
                <IconInfo size={20} />
                <span>
                  <strong>Essa festa já rolou.</strong> Valeu demais pra quem colou! Deixa seu WhatsApp aqui embaixo que
                  a gente te avisa quando abrir a venda da próxima.
                </span>
              </div>
            )}
            {!s.past && tickets.length === 0 && (
              <div className="notice" style={{ marginTop: 8 }}>
                <IconInfo size={20} />
                <span>
                  <strong>Valores em breve.</strong> Os preços e a abertura das vendas serão divulgados pela Atlética.
                </span>
              </div>
            )}
            <div className="tickets">
              {(s.past ? [] : tickets).map((c) => (
                <article className="ticket" key={c.id}>
                  <div className="ticket-main">
                    <span className="label">Pista · {e.name}</span>
                    <h3 className="ticket-name">{c.label}</h3>
                    {c.description && <p className="ticket-desc">{c.description}</p>}
                  </div>
                  <div className="ticket-stub">
                    <div className="ticket-price">
                      <small>R$</small>
                      {(c.priceCents / 100).toFixed(2).replace(".", ",")}
                    </div>
                    {c.lot && !c.exhausted && (
                      <p className="lot-info">
                        <strong>{c.lot.label}</strong>
                        {c.lot.endsAt && <> · até {formatDateTime(c.lot.endsAt)}</>}
                        {c.lot.next && (
                          <>
                            {" "}
                            · depois {c.lot.next.label}: {formatBRL(c.lot.next.priceCents)}
                          </>
                        )}
                      </p>
                    )}
                    {s.canBuy && !c.exhausted ? (
                      <Link
                        className="btn"
                        href={`/comprar?categoria=${c.id}`}
                        aria-label={`Comprar ingresso ${c.label}`}
                      >
                        Comprar
                      </Link>
                    ) : (
                      <span className="btn" aria-disabled="true">
                        {s.soldOut || c.exhausted ? "Esgotado" : "Em breve"}
                      </span>
                    )}
                    {fee > 0 && (
                      <p className="ticket-fee">
                        + <strong>{formatBRL(fee)}</strong> de taxa de serviço por ingresso · total{" "}
                        <strong>{formatBRL(c.priceCents + fee)}</strong>
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <div className="notice" style={{ marginTop: 18 }}>
              <IconInfo size={20} />
              <span>
                O ingresso é <strong>individual e nominal</strong>.{" "}
                {qr ? (
                  <>
                    Depois que o pagamento é aprovado, <strong>seu ingresso com QR Code aparece na tela</strong>: mostre
                    o QR na portaria junto com um documento oficial com foto no mesmo nome.
                  </>
                ) : (
                  <>
                    Não enviamos ingresso por e-mail nem por WhatsApp. Depois que o pagamento é aprovado,{" "}
                    <strong>seu nome completo entra na lista oficial da portaria</strong>. Leve um documento oficial com
                    foto.
                  </>
                )}
              </span>
            </div>
            {!s.canBuy && (
              <div id="avise" style={{ scrollMarginTop: 90 }}>
                {s.soldOut && !s.past ? (
                  <ContactSignup
                    kind="waitlist"
                    title="Lista de espera"
                    text="Esgotou, mas pode abrir vaga. Deixa seu nome e WhatsApp: se alguém desistir ou liberarem mais ingressos, a Atlética chama na ordem da lista."
                    categories={tickets.map((c) => ({ id: c.id, label: c.label }))}
                  />
                ) : (
                  <ContactSignup
                    kind="notify"
                    title={s.past ? "Me avise da próxima festa" : "Me avise quando abrir"}
                    text="Só nome e WhatsApp. Você recebe uma mensagem quando a venda abrir."
                  />
                )}
              </div>
            )}
          </div>
        </section>

        {/* COMO FUNCIONA -------------------------------------------------- */}
        <section className="section" aria-labelledby="t-como">
          <div className="container">
            <span className="label">Sem complicação</span>
            <h2 className="section-title" id="t-como">
              Como <em>funciona</em>
            </h2>
            <ol className="steps">
              <li>
                <strong>Preencha seu nome</strong>
                <span>Igual ao do seu documento — é por ele que você entra.</span>
              </li>
              <li>
                <strong>Escolha a categoria</strong>
                <span>
                  {tickets.length > 0
                    ? `${tickets.map((c) => c.label).join(", ")}. O valor aparece antes de pagar.`
                    : "O valor aparece antes de pagar."}
                </span>
              </li>
              <li>
                <strong>Pague com Pix ou cartão</strong>
                <span>Pagamento seguro pelo Mercado Pago.</span>
              </li>
              <li>
                <strong>{qr ? "Seu QR Code" : "Seu nome na lista"}</strong>
                <span>
                  {qr
                    ? "Pagamento aprovado = ingresso com QR Code na tela. Mostre na entrada com seu documento."
                    : "Pagamento aprovado = nome na lista oficial da portaria."}
                </span>
              </li>
            </ol>
          </div>
        </section>

        {/* REGRAS + CAMAROTE ---------------------------------------------- */}
        <section className="section" id="regras" aria-labelledby="t-regras">
          <div className="container">
            <span className="label">Leia antes de comprar</span>
            <h2 className="section-title" id="t-regras">
              Regras de <em>entrada</em>
            </h2>
            {/* Sem camarote, as regras ocupam a largura toda (em duas colunas no computador). */}
            <div className={showCamarote ? "grid-2" : "rules-solo"}>
              <div className="card">
                <ul className="rules">
                  {s.terms.rules.map((r) => (
                    <li key={r}>
                      {/proib|não será permitid|descumpr/i.test(r) ? <IconBan size={18} /> : <IconCheck size={18} />}
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
                <p style={{ margin: "16px 0 0" }}>
                  <Link href="/regras">Ver regras completas, reembolso, cancelamento e transferência →</Link>
                </p>
              </div>
              <div
                className={showCamarote ? "card camarote" : "card"}
                style={showCamarote ? undefined : { alignSelf: "start" }}
              >
                {showCamarote && (
                  <>
                    <Crown className="crown-bg" />
                    <span className="label">Área VIP</span>
                    <h3 className="section-title" style={{ fontSize: "1.8rem" }}>
                      Camarote
                    </h3>
                    {e.camarote.trim() && <p>{e.camarote}</p>}
                    <div className="notice notice-warn">
                      <IconInfo size={20} />
                      <span>
                        {camaroteCategory
                          ? `O camarote é um adicional de ${formatBRL(camaroteCategory.priceCents)}: marque a opção na compra do seu ingresso. Quem já comprou pode comprar só o camarote, na mesma página.`
                          : "O camarote não é vendido pelo site nesta edição."}
                      </span>
                    </div>
                    <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "22px 0" }} />
                  </>
                )}
                <span className="label">Classificação etária</span>
                <p style={{ marginBottom: 0 }}>
                  <strong style={{ color: "var(--cream)" }}>{e.ageRating}</strong> Poderá ser exigido documento oficial
                  com foto na entrada.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SOBRE + CARTAZ ------------------------------------------------- */}
        <section className="section" aria-labelledby="t-sobre">
          <div className="container mascot-strip">
            <img
              src="/images/invictus-puma.webp"
              alt="Puma, mascote da Invictus, segurando o bastão de Asclépio"
              width={360}
              height={347}
              loading="lazy"
            />
            <div>
              <span className="label">A.A.A.MED.TB</span>
              <h2 className="section-title" id="t-sobre">
                A festa da <em>Invictus</em>
              </h2>
              <p style={{ fontSize: "1.08rem" }}>{e.about}</p>
              {s.canBuy && (
                <Link href="/comprar" className="btn" style={{ marginTop: 8 }}>
                  Quero meu ingresso
                </Link>
              )}
            </div>
          </div>
          {poster && (
            <div className="container" style={{ marginTop: 40 }}>
              <details className="card poster-mobile">
                <summary style={{ cursor: "pointer", fontWeight: 700, color: "var(--neon)" }}>
                  Ver cartaz oficial
                </summary>
                <img
                  src={poster}
                  alt={`Cartaz oficial da ${e.name}`}
                  loading="lazy"
                  style={{ marginTop: 14, borderRadius: 12 }}
                />
              </details>
            </div>
          )}
        </section>
        {/* FOTOS DAS ÚLTIMAS FESTAS (só aparece quando há fotos no painel) */}
        {preview.length > 0 && (
          <section className="section" aria-labelledby="t-fotos">
            <div className="container">
              <span className="label">Já rolou</span>
              <h2 className="section-title" id="t-fotos">
                Fotos das <em>últimas festas</em>
              </h2>
              <ul className="gallery-grid">
                {preview.map((p) => (
                  <li key={p.id}>
                    <Link href="/galeria" aria-label={`Ver fotos de ${p.album}`} className="gallery-thumb">
                      <img
                        src={`/api/galeria/${p.id}`}
                        alt={p.caption ?? `Foto de ${p.album}`}
                        loading="lazy"
                        decoding="async"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
              <p style={{ marginTop: 14 }}>
                <Link href="/galeria" className="btn btn-ghost">
                  Ver todas as fotos
                </Link>
              </p>
            </div>
          </section>
        )}
      </main>

      <SiteFooter event={e} />

      {s.canBuy && s.minPriceCents !== null && (
        <div className="mobile-buy">
          <span className="mb-price">
            a partir de
            <strong>{formatBRL(s.minPriceCents)}</strong>
            {fee > 0 && <>+ {formatBRL(fee)} taxa</>}
          </span>
          <Link href="/comprar" className="btn">
            Comprar ingresso
          </Link>
        </div>
      )}
    </>
  );
}
