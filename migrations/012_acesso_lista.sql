-- Acesso só da lista (segurança): um login próprio, separado da portaria por QR Code e do painel.
-- Quem entra vê apenas a lista dos ingressos aprovados da festa atual, com busca. Nada mais.

-- Hash (scrypt) do código que a organização passa para quem vai conferir a lista.
-- NULL = acesso desativado.
ALTER TABLE settings ADD COLUMN list_code_hash text;

-- A mesma tabela de sessões da portaria guarda as duas, e o "escopo" impede usar uma sessão no lugar da outra:
-- 'scanner' abre o leitor de QR Code, 'list' abre só a lista.
ALTER TABLE door_sessions
  ADD COLUMN scope text NOT NULL DEFAULT 'scanner' CHECK (scope IN ('scanner', 'list'));
