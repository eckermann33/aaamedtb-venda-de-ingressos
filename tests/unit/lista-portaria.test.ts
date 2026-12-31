import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDoorSession, doorFromToken, verifyListCode } from "@/server/auth";
import { revokeDoorSessions, setEntryMode, setListCode } from "@/server/checkin";
import {
  applyPayment,
  createManualTickets,
  createPurchase,
  PurchaseError,
  removeTicket,
  setAthletic,
} from "@/server/purchases";
import { guardList } from "@/server/reports";
import { loadSettings } from "@/server/settings";
import { deps, FakeMp, request, resetDb, sql } from "./helpers";

let terms: number;
let mp: FakeMp;

beforeEach(async () => {
  terms = await resetDb();
  mp = new FakeMp();
  await sql()`UPDATE settings SET entry_mode = 'list', door_code_hash = NULL, list_code_hash = NULL`;
  await sql()`DELETE FROM door_sessions`;
});

afterAll(async () => {
  await sql().end();
});

async function pay(name: string, categoryId = "feminino") {
  const lead = await createPurchase(deps(mp), request(terms, { fullName: name, categoryId }));
  await applyPayment(sql(), mp.pay({ id: lead.id, amount_cents: 2300, payment_method: "pix" }, "approved"));
  return lead.id;
}

describe("acesso só da lista (segurança)", () => {
  it("começa desativado e só aceita o código definido pela organização", async () => {
    expect((await loadSettings(sql())).listCodeSet).toBe(false);
    expect(await verifyListCode(sql(), "qualquer-coisa")).toBe(false);
    expect(await setListCode(sql(), "LISTA-2026")).toEqual({ active: true });
    expect((await loadSettings(sql())).listCodeSet).toBe(true);
    expect(await verifyListCode(sql(), "LISTA-2026")).toBe(true);
    expect(await verifyListCode(sql(), "lista-2026")).toBe(false);
    expect(await verifyListCode(sql(), "")).toBe(false);
    // O código guardado é um hash, nunca o texto.
    const [row] = await sql()<{ list_code_hash: string }[]>`SELECT list_code_hash FROM settings`;
    expect(row.list_code_hash).not.toContain("LISTA-2026");
  });

  it("recusa código curto e desativa com código vazio", async () => {
    await expect(setListCode(sql(), "123")).rejects.toSatisfy(
      (e: unknown) => e instanceof PurchaseError && e.code === "invalid_list_code" && /lista/.test(e.message),
    );
    await setListCode(sql(), "LISTA-2026");
    expect(await setListCode(sql(), "  ")).toEqual({ active: false });
    expect(await verifyListCode(sql(), "LISTA-2026")).toBe(false);
    expect((await loadSettings(sql())).listCodeSet).toBe(false);
  });

  it("a sessão da lista não abre o leitor, e a do leitor não abre a lista", async () => {
    const list = await createDoorSession(sql(), "Segurança Lista", "list");
    const scanner = await createDoorSession(sql(), "Segurança Leitor");
    expect(await doorFromToken(sql(), list.token, "list")).toEqual({ label: "Segurança Lista", adminId: null });
    expect(await doorFromToken(sql(), list.token)).toBeNull(); // como leitor: não vale
    expect(await doorFromToken(sql(), scanner.token)).toEqual({ label: "Segurança Leitor", adminId: null });
    expect(await doorFromToken(sql(), scanner.token, "list")).toBeNull(); // como lista: não vale
  });

  it("trocar ou desativar o código desconecta só a lista; o leitor segue de pé (e vice-versa)", async () => {
    const list = await createDoorSession(sql(), "Segurança Lista", "list");
    const scanner = await createDoorSession(sql(), "Segurança Leitor");
    await setListCode(sql(), "NOVO-CODIGO");
    expect(await doorFromToken(sql(), list.token, "list")).toBeNull();
    expect(await doorFromToken(sql(), scanner.token)).not.toBeNull();

    const list2 = await createDoorSession(sql(), "Segurança Lista 2", "list");
    await revokeDoorSessions(sql());
    expect(await doorFromToken(sql(), scanner.token)).toBeNull();
    expect(await doorFromToken(sql(), list2.token, "list")).not.toBeNull();
    // Voltar o modo de entrada para a lista impressa também não derruba a lista da segurança.
    await setEntryMode(sql(), { mode: "list" });
    expect(await doorFromToken(sql(), list2.token, "list")).not.toBeNull();
  });
});

describe("lista que a segurança enxerga", () => {
  it("traz só ingressos aprovados da festa atual, em ordem alfabética", async () => {
    await pay("Zélia Prado");
    await pay("Ana Lima");
    // Pendente (não pagou) e recusado não entram.
    await createPurchase(deps(mp), request(terms, { fullName: "Pendente Silva", categoryId: "feminino" }));
    const refused = await createPurchase(
      deps(mp),
      request(terms, { fullName: "Recusada Souza", categoryId: "feminino" }),
    );
    await applyPayment(sql(), mp.pay({ id: refused.id, amount_cents: 2300, payment_method: "pix" }, "rejected"));

    const rows = await guardList(sql());
    expect(rows.map((r) => r.full_name)).toEqual(["Ana Lima", "Zélia Prado"]);
    expect(rows.every((r) => /^INV-/.test(r.ticket_code))).toBe(true);
  });

  it("inclui os manuais e a Atlética, e tira quem foi removido da lista", async () => {
    const id = await pay("Bruno Costa");
    const [manual] = await createManualTickets(sql(), {
      names: ["Carla Manual"],
      categoryId: "masculino",
      priceCents: null,
      phone: null,
      note: "vendeu no qg",
    });
    await pay("Diego Atlética");
    const [{ id: athId }] = await sql()<{ id: string }[]>`SELECT id FROM purchases WHERE full_name = 'Diego Atlética'`;
    await setAthletic(sql(), athId, true);

    let rows = await guardList(sql());
    expect(rows.map((r) => r.full_name).sort()).toEqual(["Bruno Costa", "Carla Manual", "Diego Atlética"]);
    expect(rows.find((r) => r.full_name === "Diego Atlética")?.athletic).toBe(true);

    await removeTicket(sql(), id, "teste");
    await removeTicket(sql(), manual.id, "teste");
    rows = await guardList(sql());
    expect(rows.map((r) => r.full_name)).toEqual(["Diego Atlética"]);
  });

  it("não vaza telefone, valores nem o código do QR Code", async () => {
    await pay("Eva Dados");
    const [row] = await guardList(sql());
    expect(Object.keys(row).sort()).toEqual([
      "athletic",
      "blocked",
      "camarote",
      "category_label",
      "checked_in_at",
      "checked_in_by",
      "full_name",
      "ticket_code",
    ]);
  });

  it("ignora ingressos de uma festa anterior", async () => {
    await pay("Fabio Antigo");
    await sql()`UPDATE settings SET edition = edition + 1`;
    expect(await guardList(sql())).toEqual([]);
    await pay("Gina Nova");
    expect((await guardList(sql())).map((r) => r.full_name)).toEqual(["Gina Nova"]);
  });
});
