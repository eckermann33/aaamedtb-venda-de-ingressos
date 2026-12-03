import { expect, test } from "@playwright/test";
import { createPurchaseViaApi, db, fillStep1, loginAdmin, payViaMock, readyEvent } from "./helpers";

test.beforeEach(async () => {
  await readyEvent();
});

test("lotes: painel cadastra, site mostra o lote e vira sozinho quando acaba", async ({ page, request, baseURL }) => {
  await loginAdmin(page);
  await page.goto("/admin/lotes");
  const fem = page.locator(".panel", { has: page.getByRole("heading", { name: /^Feminino/ }) });
  await fem.getByText("Adicionar lote em Feminino").click();
  await fem.getByLabel("Preço (R$)").fill("15,00");
  await fem.getByLabel("Quantidade de ingressos").fill("1");
  await fem.getByRole("button", { name: "Adicionar lote" }).click();
  await expect(fem.getByRole("cell", { name: "1º lote" })).toBeVisible();
  // O formulário continua aberto depois de salvar.
  await expect(fem.getByLabel("Nome do lote")).toHaveValue("2º lote");
  await fem.getByLabel("Preço (R$)").fill("25,00");
  await fem.getByRole("button", { name: "Adicionar lote" }).click();
  await expect(fem.getByRole("cell", { name: "2º lote" })).toBeVisible();

  await page.goto("/");
  const ticket = page.locator("article.ticket", { hasText: "Feminino" });
  await expect(ticket).toContainText("15,00");
  await expect(ticket).toContainText("1º lote");
  await expect(ticket).toContainText("depois 2º lote: R$ 25,00");

  const p = await createPurchaseViaApi(request, baseURL!, { name: "Primeira Do Lote" });
  expect(p.amountCents).toBe(1800);
  await page.reload();
  await expect(ticket).toContainText("25,00");
  await expect(ticket).toContainText("2º lote");
});

test("quem não finalizou: aparece no painel e o link refaz o pedido preenchido", async ({ page, request, baseURL }) => {
  const p = await createPurchaseViaApi(request, baseURL!, {
    name: "Desistente Teste Souza",
    category: "masculino",
  });
  await db`UPDATE purchases SET expires_at = now() - interval '1 minute' WHERE id = ${p.id}`;

  await loginAdmin(page);
  await page.goto("/admin/nao-finalizaram");
  const row = page.getByRole("row", { name: /Desistente Teste Souza/ });
  await expect(row).toContainText("(42) 99999-8888");
  const wa = await row.getByRole("link", { name: "WhatsApp" }).getAttribute("href");
  expect(wa).toContain("https://wa.me/5542999998888?text=");
  expect(decodeURIComponent(wa!)).toContain(`/comprar?refazer=${p.id}`);
  await row.getByRole("button", { name: "Marcar como chamado" }).click();
  await expect(row.getByRole("button", { name: "Desmarcar" })).toBeVisible();

  await page.goto(`/comprar?refazer=${p.id}`);
  await expect(page.getByLabel("Nome completo")).toHaveValue("Desistente Teste Souza");
  await expect(page.getByLabel("Celular / WhatsApp")).toHaveValue("(42) 99999-8888");
  await expect(page.locator("label.choice", { hasText: "Masculino" }).locator("input")).toBeChecked();

  // Depois de pago, some da lista.
  await payViaMock(p, "approved");
  await page.goto("/admin/nao-finalizaram");
  await expect(page.getByText("Ninguém por aqui")).toBeVisible();
});

test("esgotado: lista de espera no site e no painel", async ({ page, request, baseURL }) => {
  await readyEvent({ capacity: 1 });
  await createPurchaseViaApi(request, baseURL!, { name: "Reserva Unica Teste" });
  await page.goto("/comprar");
  await expect(page.getByRole("heading", { name: "Ingressos esgotados" })).toBeVisible();
  await page.getByLabel("Nome completo").fill("Fila Espera Teste");
  await page.getByLabel("Celular/WhatsApp com DDD").fill("(42) 98888-7777");
  await page.getByRole("button", { name: "Entrar na lista de espera" }).click();
  await expect(page.getByText("Marque que aceita receber")).toBeVisible();
  await page.getByText("Aceito receber mensagem").click();
  await page.getByRole("button", { name: "Entrar na lista de espera" }).click();
  await expect(page.getByText("Você está na lista de espera")).toBeVisible();

  await loginAdmin(page);
  await page.goto("/admin/contatos");
  const row = page.getByRole("row", { name: /Fila Espera Teste/ });
  await expect(row).toContainText("Falta avisar");
  await row.getByRole("button", { name: "Marcar como avisado" }).click();
  await expect(row).toContainText("Avisado");
});

test("festa que já passou: não vende e pede o WhatsApp para a próxima", async ({ page }) => {
  await db`UPDATE settings SET event = event || '{"date": "2020-01-10"}'::jsonb`;
  await page.goto("/");
  await expect(page.getByText("Essa festa já rolou").first()).toBeVisible();
  await expect(page.locator("article.ticket")).toHaveCount(0);
  await page.getByRole("link", { name: "Me avise da próxima" }).click();
  await page.getByLabel("Nome completo").fill("Proxima Festa Teste");
  await page.getByLabel("Celular/WhatsApp com DDD").fill("42977776666");
  await page.getByText("Aceito receber mensagem").click();
  await page.getByRole("button", { name: "Me avise" }).click();
  await expect(page.getByText("Anotado!")).toBeVisible();
  const [row] = await db`SELECT kind, phone FROM contact_signups`;
  expect(row).toMatchObject({ kind: "notify", phone: "42977776666" });
});

test("gráficos: mostram as vendas pagas e a origem", async ({ page }) => {
  await fillStep1(page, "Comprador Grafico Lima", "Feminino");
  await page.getByRole("button", { name: /com Pix/ }).click();
  await expect(page.getByText("SIMULADOR LOCAL")).toBeVisible();
  const [p] = await db`SELECT id, amount_cents FROM purchases WHERE lead_id IS NULL`;
  await payViaMock({ id: p.id, amountCents: p.amount_cents }, "approved");
  await loginAdmin(page);
  await page.goto("/admin/graficos");
  await expect(page.locator(".stat", { hasText: "Ingressos pagos" })).toContainText("1");
  await expect(page.locator(".hbar", { hasText: "Feminino" })).toContainText("R$ 20,00");
  await expect(page.getByRole("heading", { name: "Funil do site" })).toBeVisible();
});
