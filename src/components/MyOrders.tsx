"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Atalho para os pedidos feitos neste aparelho (a lista fica só no navegador). */
export function MyOrders() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("invictus:pedidos") ?? "[]");
      if (Array.isArray(saved)) {
        // Só depois de montar: no servidor não existe localStorage.
        setIds(saved.filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, 3));
      }
    } catch {
      /* armazenamento indisponível */
    }
  }, []);
  if (ids.length === 0) return null;
  return (
    <p className="my-orders">
      {ids.map((id, i) => (
        <Link key={id} href={`/pedido/${id}`} prefetch={false}>
          {i === 0 ? "Ver meu pedido" : `Pedido anterior${ids.length > 2 ? ` ${i}` : ""}`} →
        </Link>
      ))}
    </p>
  );
}
