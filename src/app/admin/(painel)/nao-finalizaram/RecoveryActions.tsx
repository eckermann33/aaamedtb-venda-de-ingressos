"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ContactedToggle({ id, contacted }: { id: string; contacted: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={contacted ? "btn btn-ghost btn-sm" : "btn btn-sm"}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch("/api/admin/recuperacao", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, contacted: !contacted }),
        });
        setBusy(false);
        if (!res.ok) alert("Não deu para salvar. Tente de novo.");
        router.refresh();
      }}
    >
      {contacted ? "Desmarcar" : "Marcar como chamado"}
    </button>
  );
}
