"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

async function post(body: unknown) {
  const res = await fetch("/api/admin/contatos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.ok;
}

export function ContactRowActions({ id, contacted, name }: { id: number; contacted: boolean; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(body: unknown) {
    setBusy(true);
    const ok = await post(body);
    setBusy(false);
    if (!ok) alert("Não deu para salvar. Tente de novo.");
    router.refresh();
  }
  return (
    <>
      <button
        className={contacted ? "btn btn-ghost btn-sm" : "btn btn-sm"}
        disabled={busy}
        onClick={() => run({ action: contacted ? "uncontacted" : "contacted", id })}
      >
        {contacted ? "Desmarcar" : "Marcar como avisado"}
      </button>{" "}
      <button
        className="btn btn-ghost btn-sm"
        disabled={busy}
        onClick={() => {
          if (confirm(`Apagar ${name} da lista?`)) run({ action: "delete", id });
        }}
      >
        Apagar
      </button>
    </>
  );
}
