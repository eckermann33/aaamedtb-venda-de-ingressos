"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export type GuardItem = {
  name: string;
  category: string;
  athletic: boolean;
  camarote: boolean;
  code: string;
  enteredAt: string | null;
  enteredBy: string | null;
  blocked: boolean;
};

type Filter = "all" | "missing" | "in";

/** Tira acentos, caixa e espaços repetidos para a busca achar "Jose" ao digitar "josé". */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function hour(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(
    new Date(iso),
  );
}

/**
 * Lista dos ingressos aprovados para a segurança: busca por nome e botão para marcar quem já entrou.
 * A marcação vale para todos os celulares com a lista aberta (atualiza sozinha a cada 20 segundos).
 */
export default function GuardList({
  items,
  label,
  eventName,
  dateText,
  fromPanel,
}: {
  items: GuardItem[];
  label: string;
  eventName: string;
  dateText: string;
  fromPanel: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Marcações feitas neste aparelho enquanto a lista do servidor ainda não voltou atualizada.
  const [local, setLocal] = useState<Record<string, { enteredAt: string | null; enteredBy: string | null }>>({});

  // Quando chega a lista nova do servidor, ela passa a valer (inclui o que outros seguranças marcaram).
  useEffect(() => setLocal({}), [items]);

  // Atualiza sozinha para ver o que os outros celulares marcaram.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20_000);
    return () => clearInterval(t);
  }, [router]);

  const merged = useMemo(() => items.map((it) => (local[it.code] ? { ...it, ...local[it.code] } : it)), [items, local]);
  const index = useMemo(
    () => merged.map((it) => ({ it, hay: fold(`${it.name} ${it.category} ${it.code}`) })),
    [merged],
  );
  const tokens = fold(query).split(" ").filter(Boolean);
  const entered = merged.filter((it) => it.enteredAt).length;
  const shown = index.filter(({ it, hay }) => {
    if (filter === "in" && !it.enteredAt) return false;
    if (filter === "missing" && it.enteredAt) return false;
    return tokens.length === 0 || tokens.every((t) => hay.includes(t));
  });

  async function toggle(it: GuardItem) {
    const next = !it.enteredAt;
    if (!next && !confirm(`Desmarcar a entrada de ${it.name}?`)) return;
    if (
      next &&
      it.blocked &&
      !confirm(`${it.name} está na lista de BLOQUEADOS da organização. Marcar a entrada mesmo assim?`)
    )
      return;
    setSaving(it.code);
    setError(null);
    try {
      const res = await fetch("/api/lista-portaria/entrada", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: it.code, entered: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) return window.location.reload();
        setError(data?.error?.message ?? "Não foi possível salvar. Confira a internet.");
        return;
      }
      setLocal((cur) => ({ ...cur, [it.code]: { enteredAt: data.checkedInAt, enteredBy: data.checkedInBy } }));
      if (next) setQuery("");
    } catch {
      setError("Sem internet. Tente de novo.");
    } finally {
      setSaving(null);
    }
  }

  const tab = (f: Filter, text: string) => (
    <button
      type="button"
      className={`btn btn-sm ${filter === f ? "" : "btn-ghost"}`}
      aria-pressed={filter === f}
      onClick={() => setFilter(f)}
      style={{ flex: 1 }}
    >
      {text}
    </button>
  );

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "12px 14px 40px" }}>
      <header style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "6px 0 12px" }}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <h1 className="admin-title" style={{ margin: 0, fontSize: "1.25rem" }}>
            {eventName}
          </h1>
          <p className="hint" style={{ margin: 0 }}>
            Lista de ingressos aprovados{dateText ? ` · ${dateText}` : ""} · {label}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              router.refresh();
              setTimeout(() => setBusy(false), 800);
            }}
          >
            {busy ? "Atualizando…" : "Atualizar"}
          </button>
          {!fromPanel && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await fetch("/api/lista-portaria/logout", { method: "POST" }).catch(() => null);
                window.location.reload();
              }}
            >
              Sair
            </button>
          )}
        </div>
      </header>

      <div style={{ position: "sticky", top: 0, background: "var(--bg, #0b0614)", padding: "8px 0 10px", zIndex: 2 }}>
        <label htmlFor="busca" className="sr-only">
          Buscar por nome
        </label>
        <input
          id="busca"
          className="input"
          type="search"
          inputMode="search"
          placeholder="Buscar por nome…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ fontSize: "1.1rem", padding: "14px 14px" }}
        />
        <div style={{ display: "flex", gap: 6, marginTop: 8 }} role="group" aria-label="Filtrar">
          {tab("all", `Todos (${merged.length})`)}
          {tab("missing", `Faltam (${merged.length - entered})`)}
          {tab("in", `Entraram (${entered})`)}
        </div>
        <p className="hint" style={{ margin: "6px 2px 0" }} role="status">
          {entered} de {merged.length} já entraram
          {tokens.length > 0 || filter !== "all" ? ` · mostrando ${shown.length}` : ""}
        </p>
        {error && (
          <p className="field-error" role="alert" style={{ margin: "6px 2px 0" }}>
            {error}
          </p>
        )}
      </div>

      {shown.length === 0 ? (
        <p style={{ textAlign: "center", color: "var(--muted)", padding: 28 }}>
          {items.length === 0 ? "Nenhum ingresso aprovado ainda." : "Nenhum ingresso encontrado."}
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {shown.map(({ it }, i) => {
            const isIn = Boolean(it.enteredAt);
            return (
              <li
                key={it.code}
                data-entered={isIn ? "true" : undefined}
                data-blocked={it.blocked ? "true" : undefined}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: `1px solid ${it.blocked ? "#ff5a6a" : isIn ? "rgba(70,220,120,0.55)" : "rgba(255,255,255,0.12)"}`,
                  background: it.blocked
                    ? "rgba(255,60,80,0.14)"
                    : isIn
                      ? "rgba(70,220,120,0.10)"
                      : "rgba(255,255,255,0.04)",
                }}
              >
                <span style={{ minWidth: 26, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: "1.05rem", overflowWrap: "anywhere" }}>{it.name}</strong>
                  <span className="hint">
                    {it.category}
                    {it.camarote ? " · Camarote" : ""}
                    {it.athletic ? " · Atlética" : ""} · <span className="code">{it.code}</span>
                  </span>
                  {it.blocked && (
                    <span style={{ display: "block", color: "#ff7b88", fontWeight: 800, marginTop: 2 }}>
                      BLOQUEADO — chame a organização antes de liberar
                    </span>
                  )}
                  {isIn && (
                    <span style={{ display: "block", color: "#6be39a", fontSize: "0.85rem", marginTop: 2 }}>
                      Entrou às {hour(it.enteredAt!)}
                      {it.enteredBy ? ` · ${it.enteredBy}` : ""}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${isIn ? "btn-ghost" : ""}`}
                  disabled={saving === it.code}
                  onClick={() => void toggle(it)}
                  aria-label={isIn ? `Desmarcar entrada de ${it.name}` : `Marcar que ${it.name} entrou`}
                  style={{ minWidth: 92, minHeight: 44 }}
                >
                  {saving === it.code ? "…" : isIn ? "✓ Entrou" : "Entrou"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
