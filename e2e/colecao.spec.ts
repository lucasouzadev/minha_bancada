import { expect, test } from './helpers';

test.describe('/colecao — arara @flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.clear());
    await page.goto('/colecao');
    await expect(page.getByTestId('peca')).toHaveCount(9, { timeout: 60_000 });
  });

  test('teclado: abre a peça, navega e fecha com Esc devolvendo o foco', async ({ page, errors }) => {
    void errors;
    const pecas = page.getByTestId('peca');
    await pecas.nth(1).focus();
    await page.keyboard.press('Enter');
    const viewer = page.getByTestId('viewer');
    await expect(viewer).toBeVisible();
    const title = page.locator('.rk-vtitle');
    const first = await title.textContent();
    await page.keyboard.press('ArrowRight');
    await expect(title).not.toHaveText(first ?? '');
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await expect(page.locator('[data-testid="peca"]:focus')).toHaveCount(1);
  });

  test('setas da tela trocam de peça', async ({ page, errors }) => {
    void errors;
    await page.getByTestId('peca').first().focus();
    await page.keyboard.press('Enter');
    const title = page.locator('.rk-vtitle');
    const a = await title.textContent();
    await page.getByTestId('proxima').click();
    await expect(title).not.toHaveText(a ?? '');
    await page.getByTestId('anterior').click();
    await expect(title).toHaveText(a ?? '');
  });

  test('caixa misteriosa revela uma peça e atualiza o contador', async ({ page, errors }) => {
    void errors;
    const count = page.getByTestId('count');
    const before = await count.textContent();
    await page.getByTestId('misteriosa').click();
    await page.getByTestId('acao').click();
    await expect(count).not.toHaveText(before ?? '', { timeout: 20_000 });
  });

  test('sem os modelos simulados, cai no gerador procedural', async ({ page, errors }) => {
    void errors;
    await page.route('**/roupas/*.json', (r) => r.fulfill({ status: 404, body: '' }));
    await page.goto('/colecao');
    await expect(page.getByTestId('peca')).toHaveCount(9, { timeout: 60_000 });
    await page.getByTestId('peca').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('viewer')).toBeVisible();
  });
});
