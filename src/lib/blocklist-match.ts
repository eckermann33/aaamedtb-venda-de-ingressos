/**
 * Regras de comparação da lista de bloqueio (sem banco, para poder testar e usar em qualquer lugar).
 *
 * Nome: bate quando TODAS as partes do nome bloqueado aparecem no nome digitado, sem acento e sem
 * maiúsculas, ignorando "de", "da", "dos"... Assim "João Silva" pega "JOÃO DA SILVA" e
 * "joao pedro silva". Por isso, no painel, o melhor é cadastrar o nome completo.
 *
 * Telefone: bate pelo DDD + os 8 últimos dígitos (pega o número com ou sem o 9 na frente).
 */

const LINKS = new Set(["de", "da", "do", "das", "dos", "e", "d"]);

export function nameTokens(raw: string): string[] {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, " ")
    .split(/[\s'-]+/)
    .filter((t) => t.length > 0 && !LINKS.has(t));
}

export function nameMatches(blockedName: string, typedName: string): boolean {
  const blocked = nameTokens(blockedName);
  if (blocked.length === 0) return false;
  const typed = new Set(nameTokens(typedName));
  return blocked.every((t) => typed.has(t));
}

/** Chave do telefone usada na comparação: DDD + 8 últimos dígitos. */
export function phoneKey(digits: string | null | undefined): string | null {
  if (!digits) return null;
  const d = digits.replace(/\D/g, "");
  if (d.length < 10) return null;
  return d.slice(0, 2) + d.slice(-8);
}

export function phoneMatches(blockedPhone: string | null, typedPhone: string | null): boolean {
  const a = phoneKey(blockedPhone);
  return a !== null && a === phoneKey(typedPhone);
}

export type BlockRule = { id: number; fullName: string | null; phone: string | null; reason: string | null };

/** Primeira regra que bate com algum dos nomes ou com o telefone (ou null). */
export function findBlock<T extends BlockRule>(
  rules: T[],
  names: string[],
  phone: string | null,
): { rule: T; by: "name" | "phone"; name?: string } | null {
  for (const rule of rules) {
    if (rule.phone && phoneMatches(rule.phone, phone)) return { rule, by: "phone" };
    if (rule.fullName) {
      const hit = names.find((n) => nameMatches(rule.fullName!, n));
      if (hit) return { rule, by: "name", name: hit };
    }
  }
  return null;
}

/** Aviso exibido na compra e nas regras sobre o ingresso nominal. */
export const NOMINAL_NOTICE =
  "O ingresso é nominal: compre com o nome completo da pessoa que vai usar, igual ao documento com foto. Se o nome for diferente do documento ou a compra tiver sido feita para burlar um bloqueio da organização, será cobrado um novo ingresso na entrada ou a entrada será negada, sem reembolso.";
