"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fromLocalInput, toLocalInput } from "@/lib/dates";

async function post(body: unknown) {
  const res = await fetch("/api/admin/lotes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, message: data?.error?.message as string | undefined };
}

type Values = { label: string; price: string; quantity: string; endsAt: string };

function toBody(v: Values) {
  const price = Math.round(Number(v.price.replace(",", ".")) * 100);
  return {
    label: v.label.trim(),
    priceCents: Number.isFinite(price) ? price : -1,
    quantity: v.quantity.trim() ? Math.floor(Number(v.quantity)) : null,
    endsAt: v.endsAt ? fromLocalInput(v.endsAt) : null,
  };
}

function LotFields({ v, set, idp }: { v: Values; set: (v: Values) => void; idp: string }) {
  return (
    <div className="form-grid">
      <div className="field">
        <label htmlFor={`${idp}-label`}>Nome do lote</label>
        <input
          id={`${idp}-label`}
          className="input"
          value={v.label}
          maxLength={40}
          onChange={(e) => set({ ...v, label: e.target.value })}
          placeholder="Ex.: 1º lote"
        />
      </div>
      <div className="field">
        <label htmlFor={`${idp}-price`}>Preço (R$)</label>
        <input
          id={`${idp}-price`}
          className="input"
          inputMode="decimal"
          value={v.price}
          onChange={(e) => set({ ...v, price: e.target.value })}
          placeholder="45,00"
        />
      </div>
      <div className="field">
        <label htmlFor={`${idp}-qty`}>Quantidade de ingressos</label>
        <input
          id={`${idp}-qty`}
          className="input"
          inputMode="numeric"
          value={v.quantity}
          onChange={(e) => set({ ...v, quantity: e.target.value.replace(/\D/g, "") })}
          placeholder="Vazio = sem limite"
        />
        <span className="hint">Quando vender essa quantidade, o site passa sozinho para o próximo lote.</span>
      </div>
      <div className="field">
        <label htmlFor={`${idp}-ends`}>Vira no dia (opcional)</label>
        <input
          id={`${idp}-ends`}
          className="input"
          type="datetime-local"
          value={v.endsAt}
          onChange={(e) => set({ ...v, endsAt: e.target.value })}
        />
        <span className="hint">Horário de Brasília. Vira no que acontecer primeiro: data ou quantidade.</span>
      </div>
    </div>
  );
}

export function AddLotForm({ categoryId, suggestion }: { categoryId: string; suggestion: string }) {
  const router = useRouter();
  const empty: Values = { label: suggestion, price: "", quantity: "", endsAt: "" };
  const [v, setV] = useState<Values>(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const r = await post({ action: "add", categoryId, ...toBody(v) });
        setBusy(false);
        if (!r.ok) return setError(r.message ?? "Erro ao salvar.");
        setV(empty);
        router.refresh();
      }}
    >
      <LotFields v={v} set={setV} idp={`add-${categoryId}`} />
      <button className="btn btn-sm" disabled={busy || !v.label.trim() || !v.price.trim()}>
        {busy ? "Salvando…" : "Adicionar lote"}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export type LotRowData = {
  id: number;
  label: string;
  priceCents: number;
  quantity: number | null;
  endsAt: string | null;
  sold: number;
};

export function LotRowActions({ lot, first, last }: { lot: LotRowData; first: boolean; last: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState<Values>({
    label: lot.label,
    price: (lot.priceCents / 100).toFixed(2).replace(".", ","),
    quantity: lot.quantity === null ? "" : String(lot.quantity),
    endsAt: toLocalInput(lot.endsAt),
  });
  const [busy, setBusy] = useState(false);

  async function run(body: unknown, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    const r = await post(body);
    setBusy(false);
    if (!r.ok) {
      alert(r.message ?? "Erro.");
      return false;
    }
    router.refresh();
    return true;
  }

  if (editing) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run({ action: "update", id: lot.id, ...toBody(v) })) setEditing(false);
        }}
      >
        <LotFields v={v} set={setV} idp={`edit-${lot.id}`} />
        <button className="btn btn-sm" disabled={busy}>
          Salvar
        </button>{" "}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
          Cancelar
        </button>
      </form>
    );
  }
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      <button
        className="btn btn-ghost btn-sm"
        disabled={busy || first}
        title="Subir"
        onClick={() => run({ action: "move", id: lot.id, dir: -1 })}
      >
        ↑
      </button>{" "}
      <button
        className="btn btn-ghost btn-sm"
        disabled={busy || last}
        title="Descer"
        onClick={() => run({ action: "move", id: lot.id, dir: 1 })}
      >
        ↓
      </button>{" "}
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEditing(true)}>
        Editar
      </button>{" "}
      <button
        className="btn btn-ghost btn-sm"
        disabled={busy}
        onClick={() =>
          run({ action: "end", id: lot.id }, `Encerrar "${lot.label}" agora? O site passa na hora para o próximo lote.`)
        }
      >
        Encerrar agora
      </button>{" "}
      {lot.sold === 0 && (
        <button
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => run({ action: "delete", id: lot.id }, `Apagar "${lot.label}"?`)}
        >
          Apagar
        </button>
      )}
    </span>
  );
}
