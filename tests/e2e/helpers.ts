import { expect, type APIRequestContext, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_DB, MOCK_URL } from "../../playwright.config";
import { ADMIN_EMAIL, ADMIN_PASSWORD } from "./global-setup";

// Fecha sozinha quando fica ociosa: os arquivos de teste rodam no mesmo processo e compartilham a conexão.
export const db = postgres(E2E_DB, { max: 2, idle_timeout: 2, onnotice: () => {} });

/** Evento configurado e vendas abertas (dados de TESTE, nunca de produção). */
export async function readyEvent(opts: { capacity?: number | null; salesOpen?: boolean } = {}) {
  await db`TRUNCATE payments, purchases, webhook_events, rate_limits, editions_archive, ticket_lots, contact_signups, analytics_daily RESTART IDENTITY CASCADE`;
  // Categorias usadas nos testes: feminino R$ 20 e masculino R$ 30 (as demais ficam inativas).
  await db`UPDATE ticket_categories SET active = false`;
  await db`
    INSERT INTO ticket_categories (id, label, price_cents, active, sort_order)
    VALUES ('feminino', 'Feminino', 2000, true, 1), ('masculino', 'Masculino', 3000, true, 2)
    ON CONFLICT (id) DO UPDATE SET active = true, price_cents = EXCLUDED.price_cents, label = EXCLUDED.label,
      sort_order = EXCLUDED.sort_order, description = NULL
  `;
  const [terms] = await db<{ id: number }[]>`
    INSERT INTO terms_versions (content, content_hash)
    SELECT content || ${db.json({
      refundPolicy: "[TESTE] Reembolso",
      cancellationPolicy: "[TESTE] Cancelamento",
      transferPolicy: "[TESTE] Transferência",
    })}, 'e2e-ready' FROM terms_versions ORDER BY id LIMIT 1
    ON CONFLICT (content_hash) DO UPDATE SET content_hash = EXCLUDED.content_hash
    RETURNING id
  `;
  await db`
    UPDATE settings SET sales_open = ${opts.salesOpen ?? true}, capacity = ${opts.capacity ?? null}, edition = 1,
      service_fee_cents = 300, current_terms_version_id = ${terms.id},
      event = event || ${db.json({ date: "2099-11-21", startTime: "23:00", venueName: "[TESTE] Local", venueAddress: "[TESTE] Rua 1", contactEmail: "teste@example.com" })}
  `;
  await fetch(`${MOCK_URL}/__mock/reset`, { method: "POST" });
}

export async function mockPayment(id: string, body: Record<string, unknown>) {
  const res = await fetch(`${MOCK_URL}/__mock/payments/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

/** O último Pix criado no simulador (o que a página do pedido está mostrando). */
export async function lastPix() {
  const { payments } = await mockState();
  return payments.filter((p: { payment_method_id: string }) => p.payment_method_id === "pix").at(-1);
}

/** Na etapa 2, informa o e-mail e gera o Pix. */
export async function generatePix(page: Page) {
  await page.getByLabel("E-mail para o Pix").fill("comprador@example.com");
  await page.getByRole("button", { name: /Gerar Pix/ }).click();
  await expect(page.getByRole("heading", { name: /Aguardando pagamento/ })).toBeVisible();
}

export async function mockState() {
  return (await fetch(`${MOCK_URL}/__mock/state`)).json();
}

/** Preenche a etapa 1 do formulário de compra. */
export async function fillStep1(
  page: Page,
  name: string,
  category: "Feminino" | "Masculino",
  opts: { keepOnForm?: boolean } = {},
) {
  await page.goto("/comprar");
  await page.getByLabel("Nome completo").fill(name);
  await page.getByLabel("Celular / WhatsApp").fill("(42) 99999-8888");
  await page.locator("label.choice", { hasText: category }).click();
  await page.getByText("Confirmo que tenho 18 anos ou mais").click();
  await page.getByText("Li e aceito as regras de entrada").click();
  if (opts.keepOnForm) return;
  await page.getByRole("button", { name: /Continuar/ }).click();
  await expect(page.getByText("Confira seu pedido")).toBeVisible();
}

export async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("E-mail").fill(ADMIN_EMAIL);
  await page.getByLabel("Senha").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForURL("**/admin");
}

export type ApiPurchase = { id: string; amountCents: number; checkoutUrl: string | null; state: string };

/** Cria uma compra pela API (sem passar pelas telas), como o formulário faz. */
export async function createPurchaseViaApi(
  request: APIRequestContext,
  baseURL: string,
  opts: { name: string; category?: "feminino" | "masculino"; method?: "pix" | "card"; extra?: Record<string, unknown> },
): Promise<ApiPurchase> {
  const [settings] = await db`SELECT current_terms_version_id AS t FROM settings`;
  const res = await request.post("/api/purchases", {
    headers: { Origin: baseURL },
    data: {
      clientRequestId: crypto.randomUUID(),
      fullName: opts.name,
      categoryId: opts.category ?? "feminino",
      adultConfirmed: true,
      termsAccepted: true,
      termsVersionId: settings.t,
      paymentMethod: opts.method ?? "pix",
      buyerPhone: "42999998888",
      payerEmail: "comprador@example.com",
      ...opts.extra,
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).purchase;
}

/**
 * Simula o comprador no Mercado Pago: cria uma tentativa de pagamento para a compra e
 * dispara o webhook assinado. Retorna o id do pagamento no simulador.
 */
export async function payViaMock(
  purchase: { id: string; amountCents: number },
  status: "pending" | "approved" | "rejected",
  over: Record<string, unknown> = {},
) {
  const created = await (
    await fetch(`${MOCK_URL}/__mock/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        external_reference: purchase.id,
        transaction_amount: purchase.amountCents / 100,
        payment_method_id: "pix",
        payment_type_id: "bank_transfer",
        ...over,
      }),
    })
  ).json();
  const result = await mockPayment(String(created.id), {
    status,
    ...(over.badSignature ? { badSignature: true } : {}),
  });
  return { id: String(created.id), webhookStatuses: result.webhookStatuses as number[] };
}
