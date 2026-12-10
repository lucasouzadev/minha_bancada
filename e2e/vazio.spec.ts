import { test, expect, asAdmin, expectHitSize, expectNoHorizontalScroll, shot } from './helpers';

test.describe('Telas vazias @layout', () => {
  test.beforeEach(({ api }) => { api.boxes.length = 0; api.items.length = 0; });

  test('bancada sem nada: ilustração e caminho para o editor', async ({ page, errors }) => {
    await page.goto('/');
    const empty = page.getByTestId('empty');
    await expect(empty).toBeInViewport({ ratio: 0.9 });
    await expect(page.locator('.row')).toHaveCount(0);
    await expectHitSize(page, empty.locator('a'), 'botão da tela vazia');
    await expectNoHorizontalScroll(page, 'bancada vazia');
    await shot(page, 'vazio-bancada');
    await empty.getByRole('link', { name: 'Entrar no editor' }).click();
    await expect(page.getByTestId('admin-key')).toBeVisible();
    await page.getByTestId('admin-key').fill('abc');
    await page.getByRole('button', { name: 'Mostrar' }).click();
    await expect(page.getByTestId('admin-key')).toHaveAttribute('type', 'text');
    await expectHitSize(page, page.locator('.key-in button'), 'mostrar chave');
    await shot(page, 'vazio-chave');
    void errors;
  });

  test('editor sem nada: caixas e cartas', async ({ page, errors }) => {
    await asAdmin(page);
    await page.goto('/admin');
    await expect(page.getByTestId('empty')).toContainText('Nenhuma caixa');
    await expectNoHorizontalScroll(page, 'editor vazio');
    await shot(page, 'vazio-caixas');
    await page.getByRole('radio', { name: 'Cartas' }).click();
    await expect(page.getByTestId('empty')).toContainText('Nenhuma carta');
    await shot(page, 'vazio-cartas');
    await page.goto('/');
    await page.getByRole('link', { name: 'Criar a primeira caixa' }).click();
    await expect(page.getByTestId('box-name')).toBeVisible();
    void errors;
  });
});
