"use client";

import { useState } from "react";
import { phoneDigits } from "@/lib/contact";
import { validateFullName } from "@/lib/validation";

type Props = {
  kind: "waitlist" | "notify";
  title: string;
  text: string;
  categories?: { id: string; label: string }[];
};

/** Formulário curto (nome + WhatsApp) da lista de espera e do "me avise da próxima". */
export function ContactSignup({ kind, title, text, categories = [] }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const idp = `cs-${kind}`;

  if (done) {
    return (
      <div className="card signup-card" role="status">
        <h3 className="status-title">Prontinho!</h3>
        <p className="status-text">
          {kind === "waitlist"
            ? "Você está na lista de espera. Se abrir vaga, a Atlética te chama no WhatsApp, na ordem da lista."
            : "Anotado! Quando abrir a venda, a Atlética te avisa no WhatsApp."}
        </p>
      </div>
    );
  }

  return (
    <form
      className="card signup-card"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const nameError = validateFullName(name);
        if (nameError) return setError(nameError);
        if (!phoneDigits(phone)) return setError("Informe um celular/WhatsApp com DDD, só com números.");
        if (!consent) return setError("Marque que aceita receber a mensagem no WhatsApp.");
        setBusy(true);
        setError(null);
        try {
          const res = await fetch("/api/contatos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, fullName: name, phone, categoryId: categoryId || null, consent }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) setError(data?.error?.message ?? "Não deu certo. Tente de novo.");
          else setDone(true);
        } catch {
          setError("Sem conexão. Verifique sua internet e tente de novo.");
        }
        setBusy(false);
      }}
    >
      <h3 className="status-title">{title}</h3>
      <p className="status-text">{text}</p>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${idp}-name`}>Nome completo</label>
          <input
            id={`${idp}-name`}
            className="input"
            value={name}
            maxLength={120}
            autoComplete="name"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idp}-phone`}>Celular/WhatsApp com DDD</label>
          <input
            id={`${idp}-phone`}
            className="input"
            type="tel"
            inputMode="tel"
            value={phone}
            maxLength={30}
            autoComplete="tel"
            placeholder="(42) 99999-9999"
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        {categories.length > 1 && (
          <div className="field span-2">
            <label htmlFor={`${idp}-cat`}>Categoria que você quer (opcional)</label>
            <select
              id={`${idp}-cat`}
              className="input"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Qualquer uma</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Aceito receber mensagem da Atlética Invictus no WhatsApp sobre esta e as próximas festas.</span>
      </label>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {busy ? "Enviando…" : kind === "waitlist" ? "Entrar na lista de espera" : "Me avise"}
      </button>
    </form>
  );
}
