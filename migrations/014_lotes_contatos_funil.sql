-- Lotes automáticos: cada categoria pode ter lotes em sequência (Lote 1, Lote 2...). O site vende
-- sempre o primeiro lote que ainda tem ingressos e não passou da data de virada. Os lotes são de uma
-- festa só (edition): numa festa nova começa tudo de novo.
CREATE TABLE ticket_lots (
  id          bigserial   PRIMARY KEY,
  edition     integer     NOT NULL DEFAULT current_edition(),
  category_id text        NOT NULL REFERENCES ticket_categories(id),
  sort_order  integer     NOT NULL DEFAULT 1,
  label       text        NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  price_cents integer     NOT NULL CHECK (price_cents >= 0 AND price_cents <= 1000000),
  -- Quantos ingressos este lote tem (NULL = sem limite: só vira pela data).
  quantity    integer     CHECK (quantity IS NULL OR quantity > 0),
  -- Até quando o lote vale (NULL = só vira quando acabar).
  ends_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticket_lots_edition_idx ON ticket_lots (edition, category_id, sort_order);

-- Em qual lote cada ingresso foi vendido (para contar quantos sobraram em cada lote).
ALTER TABLE purchases ADD COLUMN lot_id bigint REFERENCES ticket_lots(id) ON DELETE SET NULL;
CREATE INDEX purchases_lot_idx ON purchases (lot_id) WHERE lot_id IS NOT NULL;

-- De onde veio quem comprou pelo site (instagram, whatsapp, link de divulgação...). Sem dado pessoal.
ALTER TABLE purchases ADD COLUMN source_tag text CHECK (source_tag IS NULL OR source_tag ~ '^[a-z0-9_-]{1,30}$');

-- Quando a organização chamou no WhatsApp quem começou a compra e não terminou.
ALTER TABLE purchases ADD COLUMN recovery_contacted_at timestamptz;

-- Contatos deixados no site: lista de espera (ingressos esgotados) e "me avise" (vendas ainda não
-- abertas ou festa que já passou). Só com aceite de receber mensagem.
CREATE TABLE contact_signups (
  id           bigserial   PRIMARY KEY,
  kind         text        NOT NULL CHECK (kind IN ('waitlist', 'notify')),
  edition      integer     NOT NULL DEFAULT current_edition(),
  full_name    text        NOT NULL CHECK (length(full_name) BETWEEN 2 AND 120),
  phone        text        NOT NULL CHECK (phone ~ '^[0-9]{10,11}$'),
  category_id  text,
  consent_at   timestamptz NOT NULL DEFAULT now(),
  contacted_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, edition, phone)
);

-- Funil de vendas: contagem por dia, sem cookie e sem dado pessoal (nada de IP ou identificador).
CREATE TABLE analytics_daily (
  day     date    NOT NULL,
  edition integer NOT NULL DEFAULT current_edition(),
  event   text    NOT NULL CHECK (event IN ('visit', 'checkout_view', 'checkout_review')),
  source  text    NOT NULL CHECK (source ~ '^[a-z0-9_-]{1,30}$'),
  count   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, edition, event, source)
);
