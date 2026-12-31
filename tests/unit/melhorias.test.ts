import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { findBlock, nameMatches, phoneMatches } from "@/lib/blocklist-match";
import { isMapsUrl, mapsHref } from "@/lib/maps";
import { addBlocked, blockedTickets, removeBlocked } from "@/server/blocklist";
import { addPhoto, deletePhoto, getPhoto, listAlbums, renameAlbum, sniffImage } from "@/server/gallery";
import { applyPayment, createManualTickets, createPurchase, PurchaseError } from "@/server/purchases";
import { guardList, guardSetEntered } from "@/server/reports";
import { deps, FakeMp, request, resetDb, sql } from "./helpers";

let terms: number;
let mp: FakeMp;

beforeEach(async () => {
  terms = await resetDb();
  mp = new FakeMp();
});

afterAll(async () => {
  await sql().end();
});

const isBlocked = (e: unknown) => e instanceof PurchaseError && e.code === "blocked";

describe("comparação da lista de bloqueio", () => {
  it("nome: sem acento, sem caixa, ignorando de/da/dos e nomes do meio", () => {
    expect(nameMatches("João Silva", "JOAO DA SILVA")).toBe(true);
    expect(nameMatches("João Silva", "joão pedro silva")).toBe(true);
    expect(nameMatches("João Pedro Silva", "João Silva")).toBe(false);
    expect(nameMatches("Maria Souza", "Mariana Souza")).toBe(false);
    expect(nameMatches("", "Qualquer Um")).toBe(false);
  });

  it("telefone: com ou sem o 9, com ou sem formatação", () => {
    expect(phoneMatches("42999998888", "(42) 99999-8888")).toBe(true);
    expect(phoneMatches("42999998888", "4299998888")).toBe(true);
    expect(phoneMatches("42999998888", "41999998888")).toBe(false);
    expect(phoneMatches(null, "42999998888")).toBe(false);
    expect(findBlock([{ id: 1, fullName: null, phone: "42999998888", reason: null }], ["X Y"], null)).toBeNull();
  });
});

describe("bloqueio na compra", () => {
  it("bloqueia pelo nome de qualquer ingresso do pedido, sem contar o motivo", async () => {
    await addBlocked(sql(), { fullName: "Carlos Brigão Santos", reason: "briga" }, null);
    const attempt = createPurchase(
      deps(mp),
      request(terms, {
        fullName: "Ana Amiga",
        buyerPhone: "(42) 98888-1111",
        extraTickets: [{ fullName: "carlos brigao dos santos", categoryId: "masculino" }],
      }),
    );
    await expect(attempt).rejects.toSatisfy(
      (e: unknown) => isBlocked(e) && !/briga|bloque/i.test((e as Error).message),
    );
    expect(mp.prefCalls).toHaveLength(0);
    const [n] = await sql()<{ n: number }[]>`SELECT count(*)::int AS n FROM purchases`;
    expect(n.n).toBe(0);
    const [log] = await sql()<{ action: string }[]>`SELECT action FROM audit_log WHERE action = 'purchase_blocked'`;
    expect(log?.action).toBe("purchase_blocked");
  });

  it("bloqueia pelo celular mesmo com outro nome", async () => {
    await addBlocked(sql(), { phone: "(42) 97777-0000" }, null);
    await expect(
      createPurchase(deps(mp), request(terms, { fullName: "Outro Nome Qualquer", buyerPhone: "42977770000" })),
    ).rejects.toSatisfy(isBlocked);
  });

  it("desbloquear libera a compra", async () => {
    const p = await addBlocked(sql(), { fullName: "Maria Eduarda Souza" }, null);
    await expect(createPurchase(deps(mp), request(terms))).rejects.toSatisfy(isBlocked);
    expect(await removeBlocked(sql(), p.id)).toBe(true);
    await expect(createPurchase(deps(mp), request(terms))).resolves.toBeTruthy();
  });

  it("ingresso manual também é barrado, com mensagem clara para o painel", async () => {
    await addBlocked(sql(), { fullName: "Pedro Confusão", reason: "briga" }, null);
    await expect(
      createManualTickets(sql(), {
        names: ["Pedro Confusão"],
        categoryId: "masculino",
        priceCents: null,
        phone: null,
        note: null,
      }),
    ).rejects.toSatisfy((e: unknown) => isBlocked(e) && /lista de bloqueados/.test((e as Error).message));
  });

  it("exige nome ou telefone válido", async () => {
    await expect(addBlocked(sql(), {}, null)).rejects.toBeInstanceOf(PurchaseError);
    await expect(addBlocked(sql(), { phone: "abc" }, null)).rejects.toBeInstanceOf(PurchaseError);
  });

  it("quem já tinha ingresso aparece no painel e marcado na lista da segurança", async () => {
    const [t] = await createManualTickets(sql(), {
      names: ["Lucas Antigo"],
      categoryId: "masculino",
      priceCents: null,
      phone: "42966665555",
      note: null,
    });
    await addBlocked(sql(), { phone: "42966665555" }, null);
    expect((await blockedTickets(sql())).map((b) => b.ticketCode)).toEqual([t.ticket_code]);
    const [row] = await guardList(sql());
    expect(row.blocked).toBe(true);
  });
});

describe("marcar entrada pela lista da segurança", () => {
  async function pay(name: string) {
    const lead = await createPurchase(deps(mp), request(terms, { fullName: name }));
    await applyPayment(sql(), mp.pay({ id: lead.id, amount_cents: 2300, payment_method: "pix" }, "approved"));
    const [row] = await sql()<{ ticket_code: string }[]>`SELECT ticket_code FROM purchases WHERE id = ${lead.id}`;
    return row.ticket_code;
  }

  it("marca, mantém o primeiro horário e desmarca", async () => {
    const code = await pay("Rita Entrada");
    const first = await guardSetEntered(sql(), code, true, "Lista (Seg 1)");
    expect(first?.checkedInAt).toBeInstanceOf(Date);
    const again = await guardSetEntered(sql(), code, true, "Lista (Seg 2)");
    expect(again?.checkedInBy).toBe("Lista (Seg 1)");
    expect(again?.checkedInAt?.getTime()).toBe(first?.checkedInAt?.getTime());
    const [row] = await guardList(sql());
    expect(row.checked_in_at).not.toBeNull();
    expect((await guardSetEntered(sql(), code, false, "x"))?.checkedInAt).toBeNull();
  });

  it("não acha ingresso pendente, inexistente ou de festa anterior", async () => {
    expect(await guardSetEntered(sql(), "INV-NAOEXISTE", true, "x")).toBeNull();
    const code = await pay("Sara Antiga");
    await sql()`UPDATE settings SET edition = edition + 1`;
    expect(await guardSetEntered(sql(), code, true, "x")).toBeNull();
  });
});

describe("localização no mapa", () => {
  it("aceita só links de mapa", () => {
    expect(isMapsUrl("https://maps.app.goo.gl/AbC123")).toBe(true);
    expect(isMapsUrl("https://www.google.com/maps/place/@-24.3,-50.6,17z")).toBe(true);
    expect(isMapsUrl("https://waze.com/ul?ll=-24.3,-50.6")).toBe(true);
    expect(isMapsUrl("http://maps.app.goo.gl/AbC123")).toBe(false);
    expect(isMapsUrl("https://www.google.com/search?q=x")).toBe(false);
    expect(isMapsUrl("https://golpe.com/maps")).toBe(false);
    expect(isMapsUrl("javascript:alert(1)")).toBe(false);
  });

  it("usa o link exato ou busca pelo nome e endereço", () => {
    expect(mapsHref({ mapsUrl: "https://maps.app.goo.gl/X", venueName: "Sítio", venueAddress: null })).toBe(
      "https://maps.app.goo.gl/X",
    );
    expect(mapsHref({ mapsUrl: null, venueName: "Sítio Contatto", venueAddress: "Telêmaco Borba" })).toBe(
      "https://www.google.com/maps/search/?api=1&query=S%C3%ADtio%20Contatto%2C%20Tel%C3%AAmaco%20Borba",
    );
    expect(mapsHref({ mapsUrl: "https://golpe.com", venueName: null, venueAddress: null })).toBeNull();
  });
});

describe("galeria de fotos", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1]);

  it("confere o tipo pelos bytes", () => {
    expect(sniffImage(jpeg)).toBe("image/jpeg");
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)></svg>"))).toBeNull();
  });

  it("guarda, agrupa por festa, renomeia e apaga", async () => {
    const a = await addPhoto(sql(), { album: "Chopada Final 2026", data: jpeg, width: 100, height: 80 });
    await addPhoto(sql(), { album: "Chopada Final 2026", data: jpeg });
    await addPhoto(sql(), { album: "Calourada", data: jpeg, caption: "Galera" });
    const albums = await listAlbums(sql());
    expect(albums.map((x) => [x.album, x.photos.length]).sort()).toEqual([
      ["Calourada", 1],
      ["Chopada Final 2026", 2],
    ]);
    expect((await getPhoto(sql(), a))?.mime).toBe("image/jpeg");
    expect(await renameAlbum(sql(), "Calourada", "Calourada 2026")).toBe(1);
    expect(await deletePhoto(sql(), a)).toBe(true);
    expect(await getPhoto(sql(), a)).toBeNull();
  });

  it("recusa arquivo que não é foto e álbum vazio", async () => {
    await expect(addPhoto(sql(), { album: "X", data: new Uint8Array(20) })).rejects.toBeInstanceOf(PurchaseError);
    await expect(addPhoto(sql(), { album: "  ", data: jpeg })).rejects.toBeInstanceOf(PurchaseError);
  });
});
