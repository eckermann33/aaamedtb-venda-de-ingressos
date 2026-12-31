"use client";

import { useState } from "react";

export default function ListaLogin() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/lista-portaria/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, code }),
        }).catch(() => null);
        if (res?.ok) return window.location.reload();
        const data = await res?.json().catch(() => null);
        setError(data?.error?.message ?? "Sem conexão. Tente de novo.");
        setBusy(false);
      }}
    >
      <div className="field">
        <label htmlFor="l-name">Seu nome</label>
        <input
          id="l-name"
          className="input"
          value={name}
          maxLength={40}
          placeholder="Ex.: Segurança 1"
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="l-code">Código da lista</label>
        <input
          id="l-code"
          className="input"
          type="password"
          value={code}
          maxLength={64}
          autoComplete="off"
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-block" disabled={busy || name.trim().length < 2 || code.length < 6}>
        {busy ? "Entrando…" : "Abrir lista"}
      </button>
    </form>
  );
}
