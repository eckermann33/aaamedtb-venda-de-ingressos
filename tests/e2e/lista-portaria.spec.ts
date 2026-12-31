import { expect, test, type Page } from "@playwright/test";
import { createPurchaseViaApi, db, loginAdmin, payViaMock, readyEvent } from "./helpers";

const CODE = "LISTA-2026";

test.beforeEach(async () => {
  await readyEvent();
  await db`UPDATE settings SET entry_mode = 'list', door_code_hash = NULL, list_code_hash = NULL`;
  await db`DELETE FROM door_sessions`;
});

async function activate(page: Page, code = CODE) {
  await loginAdmin(page);
  await page.goto("/admin/portaria");
  await page.getByLabel("Código de acesso da lista").fill(code);
  await page.getByRole("button", { name: "Ativar acesso" }).click();
  await expect(page.getByText(`Anote o código da lista agora (ele não aparece de novo): ${code}`)).toBeVisible();
}

async function guardLogin(page: Page, name = "Segurança 1") {
  await page.goto("/lista-portaria");
  await page.getByLabel("Seu nome").fill(name);
  await page.getByLabel("Código da lista").fill(CODE);
  await page.getByRole("button", { name: "Abrir lista" }).click();
  await expect(page.getByLabel("Buscar por nome")).toBeVisible();
}

test("segurança entra com código próprio, vê só os aprovados e busca por nome", async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const a = await createPurchaseViaApi(request, baseURL!, { name: "Bianca Rocha Teixeira", category: "feminino" });
  await payViaMock(a, "approved");
  const b = await createPurchaseViaApi(request, baseURL!, { name: "José Antônio Moura", category: "masculino" });
  await payViaMock(b, "approved");
  // Compra que ficou pendente: não pagou, não pode aparecer.
  await createPurchaseViaApi(request, baseURL!, { name: "Pendente Santos Lima", category: "feminino" });

  // Antes de ativar, a página avisa que o acesso não está ativo e não há formulário de login.
  const guard = await browser.newContext({ baseURL });
  const gp = await guard.newPage();
  await gp.goto("/lista-portaria");
  await expect(gp.getByText("O acesso a esta lista não está ativo.")).toBeVisible();
  await expect(gp.getByLabel("Código da lista")).toHaveCount(0);

  await activate(page);

  // Código errado é recusado.
  await gp.goto("/lista-portaria");
  await gp.getByLabel("Seu nome").fill("Segurança 1");
  await gp.getByLabel("Código da lista").fill("errado-123");
  await gp.getByRole("button", { name: "Abrir lista" }).click();
  await expect(gp.getByText("Código da lista incorreto.")).toBeVisible();

  // Código certo: abre a lista só com os dois aprovados.
  await guardLogin(gp);
  await expect(gp.getByText("0 de 2 já entraram", { exact: true })).toBeVisible();
  await expect(gp.getByText("Bianca Rocha Teixeira")).toBeVisible();
  await expect(gp.getByText("José Antônio Moura")).toBeVisible();
  await expect(gp.getByText("Pendente Santos Lima")).toHaveCount(0);

  // Busca sem acento e sem caixa.
  await gp.getByLabel("Buscar por nome").fill("jose antonio");
  await expect(gp.getByText("0 de 2 já entraram · mostrando 1")).toBeVisible();
  await expect(gp.getByText("José Antônio Moura")).toBeVisible();
  await expect(gp.getByText("Bianca Rocha Teixeira")).toHaveCount(0);
  await gp.getByLabel("Buscar por nome").fill("TEIXEIRA bianca");
  await expect(gp.getByText("Bianca Rocha Teixeira")).toBeVisible();
  await gp.getByLabel("Buscar por nome").fill("zzzz");
  await expect(gp.getByText("Nenhum ingresso encontrado.")).toBeVisible();
  await gp.getByLabel("Buscar por nome").fill("");
  await expect(gp.getByText("0 de 2 já entraram", { exact: true })).toBeVisible();

  // Sem telefone, sem valores, sem código do QR na página.
  const html = await gp.content();
  expect(html).not.toContain("99999-8888");
  const [t] = await db`SELECT entry_code FROM purchases WHERE id = ${a.id}`;
  expect(html).not.toContain(t.entry_code);

  // Quem tem só a lista não alcança o painel nem as rotas do administrador.
  await gp.goto("/admin");
  await expect(gp).toHaveURL(/\/admin\/login/);
  expect((await guard.request.get("/api/admin/export?scope=all")).status()).toBe(401);
  expect(
    (
      await guard.request.post("/api/admin/lista-acesso", {
        headers: { Origin: baseURL! },
        data: { code: "OUTRO-CODIGO" },
      })
    ).status(),
  ).toBe(401);

  // E não opera o leitor de QR Code, mesmo com o modo QR ligado.
  await db`UPDATE settings SET entry_mode = 'qrcode'`;
  const lookup = await guard.request.post("/api/portaria/lookup", {
    headers: { Origin: baseURL! },
    data: { code: t.entry_code },
  });
  expect(lookup.status()).toBe(401);
  const checkin = await guard.request.post("/api/portaria/checkin", {
    headers: { Origin: baseURL! },
    data: { code: t.entry_code },
  });
  expect(checkin.status()).toBe(401);
  const [still] = await db`SELECT checked_in_at FROM purchases WHERE id = ${a.id}`;
  expect(still.checked_in_at).toBeNull();

  // Sair fecha a sessão.
  await gp.goto("/lista-portaria");
  await gp.getByRole("button", { name: "Sair" }).click();
  await expect(gp.getByLabel("Código da lista")).toBeVisible();
  await guard.close();
});

test("trocar ou desativar o código derruba quem estava com a lista aberta", async ({ page, browser, baseURL }) => {
  await activate(page);
  const guard = await browser.newContext({ baseURL });
  const gp = await guard.newPage();
  await guardLogin(gp);

  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Trocar o código da lista").fill("OUTRO-CODIGO");
  await page.getByRole("button", { name: "Trocar código" }).click();
  await expect(page.getByText("Anote o código da lista agora (ele não aparece de novo): OUTRO-CODIGO")).toBeVisible();

  // A sessão antiga não vale mais; o código antigo também não.
  await gp.reload();
  await expect(gp.getByLabel("Código da lista")).toBeVisible();
  await gp.getByLabel("Seu nome").fill("Segurança 1");
  await gp.getByLabel("Código da lista").fill(CODE);
  await gp.getByRole("button", { name: "Abrir lista" }).click();
  await expect(gp.getByText("Código da lista incorreto.")).toBeVisible();
  await gp.getByLabel("Código da lista").fill("OUTRO-CODIGO");
  await gp.getByRole("button", { name: "Abrir lista" }).click();
  await expect(gp.getByLabel("Buscar por nome")).toBeVisible();

  // Desativar derruba de novo e fecha a porta.
  await page.getByRole("button", { name: "Desativar acesso" }).click();
  await expect(page.getByText("Acesso desativado.", { exact: false })).toBeVisible();
  await gp.reload();
  await expect(gp.getByText("O acesso a esta lista não está ativo.")).toBeVisible();
  await guard.close();
});

test("administrador logado também vê a lista pelo painel", async ({ page, request, baseURL }) => {
  const a = await createPurchaseViaApi(request, baseURL!, { name: "Renata Lopes Ferraz", category: "feminino" });
  await payViaMock(a, "approved");
  await loginAdmin(page);
  await page.goto("/lista-portaria");
  await expect(page.getByText("Renata Lopes Ferraz")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sair" })).toHaveCount(0);
});

test("segurança marca quem entrou, filtra e vê quem está bloqueado", async ({ page, browser, request, baseURL }) => {
  await db`DELETE FROM blocked_people`;
  const a = await createPurchaseViaApi(request, baseURL!, { name: "Helena Prado Matos", category: "feminino" });
  await payViaMock(a, "approved");
  const b = await createPurchaseViaApi(request, baseURL!, { name: "Igor Briga Feia", category: "masculino" });
  await payViaMock(b, "approved");
  await db`INSERT INTO blocked_people (full_name, name_search) VALUES ('Igor Briga Feia', 'igor briga feia')`;
  await activate(page);

  const guard = await browser.newContext({ baseURL });
  const gp = await guard.newPage();
  await guardLogin(gp);
  await expect(gp.getByText("BLOQUEADO — chame a organização antes de liberar")).toHaveCount(1);

  await gp.getByRole("button", { name: "Marcar que Helena Prado Matos entrou" }).click();
  await expect(gp.getByRole("button", { name: "Desmarcar entrada de Helena Prado Matos" })).toBeVisible();
  await expect(gp.getByText("1 de 2 já entraram", { exact: true })).toBeVisible();
  const [row] = await db`SELECT checked_in_at, checked_in_by FROM purchases WHERE id = ${a.id}`;
  expect(row.checked_in_at).not.toBeNull();
  expect(row.checked_in_by).toBe("Lista (Segurança 1)");

  await gp.getByRole("button", { name: /^Faltam/ }).click();
  await expect(gp.getByText("Helena Prado Matos")).toHaveCount(0);
  await expect(gp.getByText("Igor Briga Feia")).toBeVisible();
  await gp.getByRole("button", { name: /^Entraram/ }).click();
  await expect(gp.getByText("Helena Prado Matos")).toBeVisible();

  // Desmarcar pede confirmação.
  gp.once("dialog", (d) => d.accept());
  await gp.getByRole("button", { name: "Desmarcar entrada de Helena Prado Matos" }).click();
  await expect(gp.getByText("0 de 2 já entraram · mostrando 0")).toBeVisible();
  const [after] = await db`SELECT checked_in_at FROM purchases WHERE id = ${a.id}`;
  expect(after.checked_in_at).toBeNull();
  await guard.close();
});
