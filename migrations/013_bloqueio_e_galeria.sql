-- Lista de bloqueio: pessoas que a organização não quer mais nas festas (briga, confusão...).
-- Quem bate com um nome OU um telefone daqui não consegue comprar pelo site nem ser lançado
-- pelo painel, e aparece marcado na lista da portaria.
CREATE TABLE blocked_people (
  id          bigserial   PRIMARY KEY,
  -- Nome como foi digitado no painel (para mostrar) e normalizado (sem acento, minúsculo) para comparar.
  full_name   text,
  name_search text,
  -- Celular só com dígitos (DDD + número).
  phone       text,
  reason      text,
  created_by  integer     REFERENCES admins(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (name_search IS NOT NULL OR phone IS NOT NULL)
);

-- Galeria de fotos das últimas festas. As fotos ficam no próprio banco (a hospedagem não tem disco
-- permanente) e chegam já reduzidas pelo painel, sem os dados de localização da câmera.
CREATE TABLE gallery_photos (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  album      text        NOT NULL CHECK (length(album) BETWEEN 1 AND 80),
  caption    text        CHECK (caption IS NULL OR length(caption) <= 200),
  mime       text        NOT NULL CHECK (mime IN ('image/jpeg', 'image/webp', 'image/png')),
  data       bytea       NOT NULL,
  bytes      integer     NOT NULL,
  width      integer,
  height     integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gallery_photos_album_idx ON gallery_photos (album, created_at);
