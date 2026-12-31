"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

async function post(body: unknown) {
  const res = await fetch("/api/admin/bloqueados", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, message: data?.error?.message as string | undefined };
}

export function AddBlockForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const r = await post({
          action: "add",
          fullName: fullName || null,
          phone: phone || null,
          reason: reason || null,
        });
        setBusy(false);
        if (!r.ok) return setMsg({ ok: false, text: r.message ?? "Erro ao salvar." });
        setMsg({ ok: true, text: "Bloqueado. A partir de agora essa pessoa não consegue comprar." });
        setFullName("");
        setPhone("");
        setReason("");
        router.refresh();
      }}
    >
      <div className="form-grid">
        <div className="field">
          <label htmlFor="b-name">Nome completo</label>
          <input
            id="b-name"
            className="input"
            value={fullName}
            maxLength={120}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ex.: João Pedro da Silva"
            autoComplete="off"
          />
          <span className="hint">
            Use o nome completo: um nome curto (ex.: &quot;João Silva&quot;) pega todo mundo que tem João e Silva no
            nome.
          </span>
        </div>
        <div className="field">
          <label htmlFor="b-phone">Celular/WhatsApp com DDD</label>
          <input
            id="b-phone"
            className="input"
            type="tel"
            value={phone}
            maxLength={30}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="(42) 99999-9999"
            autoComplete="off"
          />
          <span className="hint">Pode preencher só o nome, só o telefone ou os dois.</span>
        </div>
        <div className="field span-2">
          <label htmlFor="b-reason">Motivo (só a organização vê)</label>
          <input
            id="b-reason"
            className="input"
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: briga na Chopada Final"
          />
        </div>
      </div>
      <button className="btn" disabled={busy || (!fullName.trim() && !phone.trim())}>
        {busy ? "Salvando…" : "Bloquear"}
      </button>
      {msg && (
        <p className={msg.ok ? "hint" : "field-error"} role={msg.ok ? "status" : "alert"} style={{ marginTop: 10 }}>
          {msg.text}
        </p>
      )}
    </form>
  );
}

export function UnblockButton({ id, label }: { id: number; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn btn-ghost btn-sm"
      disabled={busy}
      onClick={async () => {
        if (!confirm(`Tirar ${label} da lista de bloqueio? A pessoa volta a poder comprar.`)) return;
        setBusy(true);
        const r = await post({ action: "remove", id });
        setBusy(false);
        if (!r.ok) alert(r.message ?? "Erro ao remover.");
        router.refresh();
      }}
    >
      Desbloquear
    </button>
  );
}
