import { expect, test } from "@playwright/test";
import zlib from "node:zlib";
import { db, loginAdmin, readyEvent } from "./helpers";

test.beforeEach(async () => {
  await readyEvent();
  await db`DELETE FROM blocked_people`;
  await db`DELETE FROM gallery_photos`;
});

/** PNG 40x30 de uma cor só, gerado na hora. */
function png(): Buffer {
  const w = 40;
  const h = 30;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: h }, () => Buffer.from([0, ...Array(w).fill([166, 60, 255]).flat()])));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test("bloqueado pelo painel não consegue comprar pelo site", async ({ page, request, baseURL }) => {
  await loginAdmin(page);
  await page.goto("/admin/bloqueados");
  await page.getByLabel("Nome completo").fill("Ronaldo Encrenca Silva");
  await page.getByLabel("Motivo (só a organização vê)").fill("briga na chopada");
  await page.getByRole("button", { name: "Bloquear" }).click();
  await expect(page.getByRole("cell", { name: "Ronaldo Encrenca Silva" })).toBeVisible();

  const [settings] = await db`SELECT current_terms_version_id AS t FROM settings`;
  const res = await request.post("/api/purchases", {
    headers: { Origin: baseURL! },
    data: {
      clientRequestId: crypto.randomUUID(),
      fullName: "RONALDO ENCRENCA DA SILVA",
      categoryId: "feminino",
      adultConfirmed: true,
      termsAccepted: true,
      termsVersionId: settings.t,
      paymentMethod: "pix",
      buyerPhone: "42988887777",
    },
  });
  expect(res.status()).toBe(403);
  const body = await res.json();
  expect(body.error.code).toBe("blocked");
  expect(body.error.message).not.toMatch(/briga|bloque/i);

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await expect(page.getByText("Ninguém bloqueado.")).toBeVisible();
});

test("aviso de nome igual ao documento aparece na compra e nas regras", async ({ page }) => {
  await page.goto("/regras");
  await expect(page.getByRole("heading", { name: "Nome igual ao documento" })).toBeVisible();
  await page.goto("/comprar");
  await expect(page.getByText(/compre com o nome completo da pessoa que vai usar/).first()).toBeVisible();
});

test("página da festa tem o botão de abrir no mapa", async ({ page }) => {
  await db`UPDATE settings SET event = event || ${db.json({ mapsUrl: "https://maps.app.goo.gl/Teste123" })}`;
  await page.goto("/");
  const link = page.getByRole("link", { name: "Abrir no mapa" });
  await expect(link).toHaveAttribute("href", "https://maps.app.goo.gl/Teste123");
  await expect(link).toHaveAttribute("target", "_blank");
  await db`UPDATE settings SET event = event - 'mapsUrl'`;
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Abrir no mapa" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/,
  );
});

test("painel envia fotos e elas aparecem na galeria do site", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/galeria");
  await page.getByLabel("Festa / álbum").fill("Chopada Final 2026");
  await page.getByLabel("Fotos").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: png() },
    { name: "b.png", mimeType: "image/png", buffer: png() },
  ]);
  await page.getByRole("button", { name: /Enviar 2 foto/ }).click();
  await expect(page.getByText("2 de 2 foto(s) enviada(s).")).toBeVisible();
  const rows = await db`SELECT mime, width FROM gallery_photos`;
  expect(rows).toHaveLength(2);
  expect(rows.every((r) => r.mime === "image/jpeg" && r.width === 40)).toBe(true);

  await page.goto("/galeria");
  await expect(page.getByRole("heading", { name: /Chopada Final 2026/ })).toBeVisible();
  const imgs = page.locator(".gallery-grid img");
  await expect(imgs).toHaveCount(2);
  await expect.poll(() => imgs.first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(40);
  await imgs.first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Na página inicial aparece a prévia.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Fotos das últimas festas/ })).toBeVisible();
});
