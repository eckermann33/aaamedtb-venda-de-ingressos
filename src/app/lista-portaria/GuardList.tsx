"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export type GuardItem = { name: string; category: string; athletic: boolean; camarote: boolean; code: string };

/** Tira acentos, caixa e espaços repetidos para a busca achar "Jose" ao digitar "josé". */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Lista dos ingressos aprovados, só para consulta, com busca por nome (ou categoria / código). */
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
  const [busy, setBusy] = useState(false);
  const index = useMemo(() => items.map((it) => ({ it, hay: fold(`${it.name} ${it.category} ${it.code}`) })), [items]);
  const tokens = fold(query).split(" ").filter(Boolean);
  const shown = tokens.length === 0 ? index : index.filter(({ hay }) => tokens.every((t) => hay.includes(t)));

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
        <p className="hint" style={{ margin: "6px 2px 0" }} role="status">
          {tokens.length === 0
            ? `${items.length} ingresso(s) aprovado(s)`
            : `${shown.length} de ${items.length} ingresso(s)`}
        </p>
      </div>

      {shown.length === 0 ? (
        <p style={{ textAlign: "center", color: "var(--muted)", padding: 28 }}>
          {items.length === 0 ? "Nenhum ingresso aprovado ainda." : "Nenhum ingresso encontrado com esse nome."}
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {shown.map(({ it }, i) => (
            <li
              key={it.code}
              style={{
                display: "flex",
                gap: 12,
                alignItems: "center",
                padding: "12px 14px",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.04)",
              }}
            >
              <span style={{ minWidth: 28, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: "1.05rem", overflowWrap: "anywhere" }}>{it.name}</strong>
                <span className="hint">
                  {it.category}
                  {it.camarote ? " · Camarote" : ""}
                  {it.athletic ? " · Atlética" : ""}
                </span>
              </div>
              <span className="code" style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                {it.code}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
