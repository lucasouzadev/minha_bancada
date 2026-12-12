import AxeBuilder from '@axe-core/playwright';
import { test, expect, asAdmin, openAcervo, type Page } from './helpers';

async function withoutWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind: string, ...args: any[]) {
      if (/webgl/i.test(kind)) return null;
      return original.call(this, kind as any, ...args);
    } as typeof original;
  });
}

test.describe('Fallback e demonstração @flow', () => {
  test('sem WebGL continua com filtros, caixa, cartas, preços, rota direta e teclado', async ({ page, errors }) => {
    await withoutWebGL(page);
    await page.goto('/');
    await expect(page.getByTestId('flat-page')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Visualização 2D ativada');
    await expect(page.getByTestId('flat-item')).toHaveCount(6);
    await page.getByRole('button', { name: 'cartas', exact: true }).click();
    await expect(page.getByTestId('flat-item')).toHaveCount(2);
    await page.getByRole('button', { name: 'Todas', exact: true }).click();
    await page.getByTestId('flat-item').filter({ hasText: 'Trovão' }).click();
    const detail = page.getByTestId('flat-detail');
    await expect(detail.getByRole('heading', { name: 'Trovão' })).toBeVisible();
    await expect(detail).toContainText('11,20');
    await expect(detail).toContainText('72 × 96 × 40 mm');
    await detail.getByRole('link', { name: 'Miraidon ex ×2' }).click();
    await expect(detail.getByRole('heading', { name: 'Miraidon ex' })).toBeVisible();
    await expect(detail.getByRole('table')).toBeVisible();
    await page.reload();
    await expect(detail.getByRole('heading', { name: 'Miraidon ex' })).toBeVisible();
    await detail.getByRole('link', { name: 'Voltar à bancada' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('flat-grid')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
    void errors;
  });

  test('perder o contexto preserva a rota e passa a exibir a ficha 2D', async ({ page, errors }) => {
    await openAcervo(page, '/c/trovao');
    await expect(page.getByTestId('acervo')).toHaveAttribute('data-open', 'trovao');
    await page.locator('canvas.shelf-gl').evaluate((canvas) => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    await expect(page.getByTestId('flat-detail').getByRole('heading', { name: 'Trovão' })).toBeVisible();
    await expect(page).toHaveURL(/\/c\/trovao$/);
    await expect(page.locator('canvas.gl')).toHaveCount(0);
    void errors;
  });

  test('demo funciona sem API, preserva seus links e não altera cache nem dados reais', async ({ page, errors }) => {
    const apiRequests: string[] = [];
    page.on('request', (request) => { if (request.url().startsWith('https://api.test/')) apiRequests.push(request.url()); });
    await page.addInitScript(() => localStorage.setItem('minha-bancada.vitrine.v2', 'cache-real'));
    await withoutWebGL(page);
    await page.goto('/?demo=1');
    await expect(page.getByText('Demonstração · peças e preços fictícios, somente leitura.')).toBeVisible();
    await expect(page.getByTestId('flat-item')).toHaveCount(3);
    await page.getByTestId('flat-item').filter({ hasText: 'Aurora' }).click();
    await expect(page).toHaveURL(/\/c\/aurora\?demo=1$/);
    await expect(page.getByTestId('flat-detail')).toContainText('Valores fictícios');
    await page.reload();
    await expect(page.getByTestId('flat-detail').getByRole('heading', { name: 'Aurora' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('minha-bancada.vitrine.v2'))).toBe('cache-real');
    expect(apiRequests).toEqual([]);
    await page.goto('/admin?demo=1');
    await expect(page.getByRole('heading', { name: 'Demonstração somente leitura' })).toBeVisible();
    await expect(page.getByTestId('admin-key')).toHaveCount(0);
    void errors;
  });

  test('demo também abre no renderizador 3D', async ({ page, errors }) => {
    await openAcervo(page, '/?demo=1', 3);
    await expect(page.getByTestId('demo-notice')).toBeVisible();
    await page.locator('[data-testid="slot"][data-slug="aurora"]').click();
    await expect(page).toHaveURL(/\/c\/aurora\?demo=1$/);
    await expect(page.getByTestId('sheet')).toContainText('Sol nascente');
    void errors;
  });

  test('leituras públicas não enviam chave nem guardam notas privadas; painel envia a chave de sessão', async ({ page, errors }) => {
    await asAdmin(page);
    const publicKeys: Array<string | undefined> = [], adminKeys: Array<string | undefined> = [];
    page.on('request', (request) => {
      if (!request.url().startsWith('https://api.test/') || request.method() !== 'GET') return;
      (page.url().includes('/admin') ? adminKeys : publicKeys).push(request.headers()['x-admin-key']);
    });
    await withoutWebGL(page);
    await page.goto('/');
    await expect(page.getByTestId('flat-item')).toHaveCount(6);
    const cached = await page.evaluate(() => localStorage.getItem('minha-bancada.vitrine.v2'));
    expect(cached).not.toContain('Da primeira caixa de booster.');
    expect(cached).not.toContain('Rascunho');
    expect(publicKeys.length).toBeGreaterThan(0);
    expect(publicKeys.every((key) => key === undefined)).toBe(true);
    await page.goto('/admin');
    await expect(page.getByTestId('hub-list').locator('.hub-row')).toHaveCount(5);
    expect(adminKeys.length).toBeGreaterThan(0);
    expect(adminKeys.every((key) => key === 'chave-certa')).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('minha-bancada.admin-key'))).toBeNull();
    void errors;
  });

  test('limpa chave e vitrine legadas sem importar credenciais persistidas', async ({ page, errors }) => {
    await page.addInitScript(() => {
      localStorage.setItem('minha-bancada.admin-key', 'chave-antiga');
      localStorage.setItem('minha-bancada.vitrine.v1', 'dados-antigos');
    });
    await page.goto('/admin');
    await expect(page.getByTestId('admin-key')).toBeVisible();
    expect(await page.evaluate(() => [localStorage.getItem('minha-bancada.admin-key'), localStorage.getItem('minha-bancada.vitrine.v1'), sessionStorage.getItem('minha-bancada.admin-key')])).toEqual([null, null, null]);
    void errors;
  });
});
