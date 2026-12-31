import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cleanSourceTag, sourceFromReferrer } from "@/lib/source";
import { funnel, recordEvent } from "@/server/analytics";
import { salesCharts } from "@/server/charts";
import { addSignup, deleteSignup, listSignups, markSignupContacted } from "@/server/contacts";
import { addLot, allocateLots, categoryLots, deleteLot, endLotNow, loadLots, moveLot, type Lot } from "@/server/lots";
import { getPublicSettings } from "@/server/public";
import { applyPayment, createManualTickets, createPurchase, PurchaseError } from "@/server/purchases";
import { abandonedOrders, markRecoveryContacted, reorderData } from "@/server/recovery";
import { deps, FakeMp, request, resetDb, sql } from "./helpers";

let terms: number;
let mp: FakeMp;

beforeEach(async () => {
  terms = await resetDb({ feeCents: 300 });
  mp = new FakeMp();
});

afterAll(async () => {
  await sql().end();
});

const lot = (over: Partial<Lot>): Lot => ({
  id: 1,
  categoryId: "feminino",
  sortOrder: 1,
  label: "1º lote",
  priceCents: 2000,
  quantity: null,
  endsAt: null,
  sold: 0,
  ...over,
});

describe("lotes (regras puras)", () => {
  it("vira pela quantidade e pela data, e o pedido pode cair em dois lotes", () => {
    const now = new Date("2026-10-01T12:00:00Z");
    const lots = [
      lot({ id: 1, quantity: 10, sold: 9 }),
      lot({ id: 2, sortOrder: 2, label: "2º lote", priceCents: 2500 }),
    ];
    expect(categoryLots(lots, "feminino", now).current?.id).toBe(1);
    expect(categoryLots(lots, "feminino", now).next?.id).toBe(2);
    const got = allocateLots(lots, ["feminino", "feminino", "masculino"], now);
    expect(got.map((l) => l?.id ?? null)).toEqual([1, 2, null]);

    const byDate = [lot({ id: 1, endsAt: new Date("2026-09-30T00:00:00Z") }), lot({ id: 2, sortOrder: 2 })];
    expect(categoryLots(byDate, "feminino", now).current?.id).toBe(2);
  });

  it("sem lote disponível a categoria esgota", () => {
    const lots = [lot({ quantity: 1, sold: 1 })];
    expect(categoryLots(lots, "feminino").exhausted).toBe(true);
    expect(() => allocateLots(lots, ["feminino"])).toThrow(PurchaseError);
    expect(categoryLots(lots, "masculino").exhausted).toBe(false);
  });
});

describe("lotes na compra", () => {
  it("cobra o preço do lote, conta o vendido e passa para o próximo lote sozinho", async () => {
    const l1 = await addLot(sql(), {
      categoryId: "feminino",
      label: "1º lote",
      priceCents: 1500,
      quantity: 1,
      endsAt: null,
    });
    await addLot(sql(), { categoryId: "feminino", label: "2º lote", priceCents: 2500, quantity: null, endsAt: null });

    let pub = await getPublicSettings(sql());
    const fem = pub.categories.find((c) => c.id === "feminino")!;
    expect(fem.priceCents).toBe(1500);
    expect(fem.lot?.next?.priceCents).toBe(2500);

    const first = await createPurchase(deps(mp), request(terms, { paymentMethod: "card" }));
    expect(first.ticket_price_cents).toBe(1500);
    expect(first.amount_cents).toBe(1800);
    expect(mp.prefCalls[0].items[0].title).toContain("1º lote");

    pub = await getPublicSettings(sql());
    expect(pub.categories.find((c) => c.id === "feminino")!.priceCents).toBe(2500);

    const second = await createPurchase(
      deps(mp),
      request(terms, { fullName: "Joana Prado Lima", buyerPhone: "42988887777" }),
    );
    expect(second.ticket_price_cents).toBe(2500);
    const lots = await loadLots(sql());
    expect(lots.find((l) => l.id === l1)!.sold).toBe(1);

    // Lote com venda não pode ser apagado, só encerrado.
    await expect(deleteLot(sql(), l1)).rejects.toSatisfy((e: unknown) => (e as PurchaseError).code === "lot_in_use");
  });

  it("todos os lotes acabaram: a categoria some da venda e a compra é recusada", async () => {
    const id = await addLot(sql(), {
      categoryId: "feminino",
      label: "Único",
      priceCents: 1000,
      quantity: 5,
      endsAt: null,
    });
    await endLotNow(sql(), id);
    const pub = await getPublicSettings(sql());
    expect(pub.categories.find((c) => c.id === "feminino")!.exhausted).toBe(true);
    expect(pub.soldOut).toBe(false); // masculino continua à venda
    await expect(createPurchase(deps(mp), request(terms))).rejects.toSatisfy(
      (e: unknown) => (e as PurchaseError).code === "lot_sold_out",
    );
  });

  it("ingresso manual usa o preço do lote, mas não trava quando o lote acaba", async () => {
    await addLot(sql(), { categoryId: "masculino", label: "Promo", priceCents: 2200, quantity: 1, endsAt: null });
    const rows = await createManualTickets(sql(), {
      names: ["Pedro Alves Costa", "Lucas Mendes Rocha"],
      categoryId: "masculino",
      priceCents: null,
      phone: null,
      note: null,
    });
    expect(rows.map((r) => r.ticket_price_cents)).toEqual([2200, 3000]);
  });

  it("mover lote troca a ordem", async () => {
    const a = await addLot(sql(), {
      categoryId: "feminino",
      label: "A",
      priceCents: 1000,
      quantity: null,
      endsAt: null,
    });
    const b = await addLot(sql(), {
      categoryId: "feminino",
      label: "B",
      priceCents: 2000,
      quantity: null,
      endsAt: null,
    });
    await moveLot(sql(), b, -1);
    expect(categoryLots(await loadLots(sql()), "feminino").current?.id).toBe(b);
    await moveLot(sql(), b, -1); // já é o primeiro: não muda nada
    expect(categoryLots(await loadLots(sql()), "feminino").next?.id).toBe(a);
  });
});

describe("origem e funil", () => {
  it("normaliza a origem do link e do site de onde veio", () => {
    expect(cleanSourceTag("Insta")).toBe("instagram");
    expect(cleanSourceTag("Grupo Med 2026!")).toBe("grupo-med-2026");
    expect(cleanSourceTag("<script>")).toBe("script");
    expect(cleanSourceTag("")).toBeNull();
    expect(sourceFromReferrer("https://l.instagram.com/?u=x", "site.com")).toBe("instagram");
    expect(sourceFromReferrer("https://site.com/galeria", "site.com")).toBe("direto");
    expect(sourceFromReferrer("lixo", "site.com")).toBe("direto");
  });

  it("conta visitas e pedidos por origem", async () => {
    await recordEvent(sql(), "visit", "instagram");
    await recordEvent(sql(), "visit", "instagram");
    await recordEvent(sql(), "checkout_view", "instagram");
    const p = await createPurchase(deps(mp), request(terms, { source: "ig" }));
    await applyPayment(sql(), mp.pay(p, "approved"));
    const f = await funnel(sql());
    expect(f.steps.map((s) => s.count)).toEqual([2, 1, 0, 1, 1]);
    expect(f.bySource).toContainEqual({ source: "instagram", visits: 2, orders: 1, paid: 1 });

    const charts = await salesCharts(sql());
    expect(charts.site).toBe(1);
    expect(charts.byCategory[0]).toMatchObject({ label: "Feminino", tickets: 1, revenueCents: 2000 });
    expect(charts.byHour).toHaveLength(24);
  });
});

describe("quem não finalizou", () => {
  it("lista pedidos não pagos sem ingresso, refaz com os mesmos dados e some quando paga", async () => {
    const p = await createPurchase(
      deps(mp),
      request(terms, { extraTickets: [{ fullName: "Bruno Henrique Dias", categoryId: "masculino" }] }),
    );
    let list = await abandonedOrders(sql());
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: p.id, inProgress: true, amountCents: 2300 + 3300 });
    expect(list[0].names).toEqual(["Maria Eduarda Souza", "Bruno Henrique Dias"]);

    expect(await markRecoveryContacted(sql(), p.id, true)).toBe(true);
    list = await abandonedOrders(sql());
    expect(list[0].contactedAt).not.toBeNull();

    const redo = await reorderData(sql(), p.id);
    expect(redo?.phone).toBe("42999998888");
    expect(redo?.tickets.map((t) => t.categoryId)).toEqual(["feminino", "masculino"]);

    await applyPayment(sql(), mp.pay({ ...p, amount_cents: 5600 }, "approved"));
    expect(await abandonedOrders(sql())).toHaveLength(0);
    expect(await reorderData(sql(), p.id)).toBeNull();
  });
});

describe("lista de espera e me avise", () => {
  it("exige aceite, não duplica pelo celular e marca quem já comprou", async () => {
    const base = { kind: "waitlist" as const, fullName: "Carla Dias Moura", phone: "(42) 99999-8888" };
    await expect(addSignup(sql(), { ...base, consent: false })).rejects.toSatisfy(
      (e: unknown) => (e as PurchaseError).code === "consent",
    );
    expect((await addSignup(sql(), { ...base, consent: true })).created).toBe(true);
    expect((await addSignup(sql(), { ...base, fullName: "Carla Dias", consent: true })).created).toBe(false);
    await expect(addSignup(sql(), { ...base, phone: "123", consent: true })).rejects.toSatisfy(
      (e: unknown) => (e as PurchaseError).code === "invalid_phone",
    );

    let list = await listSignups(sql(), "waitlist");
    expect(list).toHaveLength(1);
    expect(list[0].hasTicket).toBe(false);

    const p = await createPurchase(deps(mp), request(terms)); // mesmo celular 42 99999-8888
    await applyPayment(sql(), mp.pay(p, "approved"));
    list = await listSignups(sql(), "waitlist");
    expect(list[0].hasTicket).toBe(true);

    expect(await markSignupContacted(sql(), list[0].id, true)).toBe(true);
    expect((await listSignups(sql(), "waitlist"))[0].contactedAt).not.toBeNull();
    expect(await deleteSignup(sql(), list[0].id)).toBe(true);
    expect(await listSignups(sql(), "waitlist")).toHaveLength(0);
    expect(await listSignups(sql(), "notify")).toHaveLength(0);
  });

  it("festa que já passou não vende", async () => {
    await sql()`UPDATE settings SET event = event || ${sql().json({ date: "2020-01-01" })}`;
    const pub = await getPublicSettings(sql());
    expect(pub.past).toBe(true);
    expect(pub.canBuy).toBe(false);
  });
});
