import AxeBuilder from '@axe-core/playwright';
import { test, expect, asAdmin, openAcervo, openBox, type Page } from './helpers';

/** Segurança e acessibilidade: roda em um celular e um desktop (o resto das telas já cobre o layout). */
const ONLY = /^(phone|desktop)$/;
const done = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

const XSS = `<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>"'><svg onload=window.__xss=3>`;

test.describe('Segurança @flow', () => {
  test.describe.configure({ timeout: 240_000 });
  test.beforeEach(({}, info) => { test.skip(!ONLY.test(info.project.name), 'só celular e desktop'); });

  test('texto com HTML/script em todos os campos aparece como texto e nunca executa', async ({ page, api, errors }) => {
    await asAdmin(page);
    await page.goto('/admin/caixa/nova');
    await page.getByTestId('box-name').fill(`XSS ${XSS}`);
    await page.getByLabel('Subtítulo').fill(XSS);
    await page.getByLabel('Descrição').fill(XSS);
    await page.getByLabel('Etiquetas').fill(`${XSS}, ok`);
    await page.getByTestId('box-published').check();
    await done(page);
    await page.getByTestId('box-save').click();
    await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
    const slug = api.boxes.at(-1)!.slug;
    expect(slug).toMatch(/^xss[a-z0-9-]*$/);                                     // o endereço vira só letras, números e hífen
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();   // painel

    await openAcervo(page, '/', 7);
    await openBox(page, slug);
    const sh = page.getByTestId('sheet');
    await expect(sh).toContainText('<img src=x');                                // aparece como texto
    expect(await sh.locator('img[src="x"], script, svg[onload]').count()).toBe(0); // nada vira elemento
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
    void errors;
  });

  test('parâmetros na URL não injetam nada', async ({ page, errors }) => {
    const x = encodeURIComponent('"><img src=x onerror=window.__xss=1>');
    await page.goto(`/c/${x}`);
    await page.goto(`/carta/${x}`);
    await page.goto(`/?c=${x}#<svg onload=window.__xss=2>`);
    await asAdmin(page);
    await page.goto(`/admin/caixa/${x}`);
    await page.goto(`/admin?aba=${x}`);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
    void errors;
  });
});

/** axe-core (WCAG 2.1 A/AA): sem violações sérias/críticas nas telas principais. */
async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('canvas').analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id} (${v.impact}) → ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} ${n.failureSummary}`).join(' | ')}`)).toEqual([]);
}

test.describe('Acessibilidade @flow', () => {
  test.describe.configure({ timeout: 180_000 });
  test.beforeEach(({}, info) => { test.skip(!ONLY.test(info.project.name), 'só celular e desktop'); });

  test('acervo, caixa aberta, chave, painel e editor', async ({ page, errors }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });   // sem transições: o contraste é medido no estado final, não no meio do fade
    await openAcervo(page);
    await axe(page, 'acervo');
    await openBox(page, 'trovao');
    await axe(page, 'caixa');
    await page.goto('/admin');
    await expect(page.getByTestId('admin-key')).toBeVisible();
    await axe(page, 'chave');
    await asAdmin(page);
    await page.goto('/admin');
    await expect(page.locator('.hub-row').first()).toBeVisible();
    await axe(page, 'painel');
    await page.goto('/admin?aba=cartas');
    await expect(page.locator('.hub-row').first()).toBeVisible();
    await axe(page, 'painel cartas');
    await page.goto('/admin/caixa/nova');
    await page.getByTestId('box-name').fill('A11y');
    await axe(page, 'editor');
    void errors;
  });
});

test.describe('Resiliência @flow', () => {
  test.beforeEach(({}, info) => { test.skip(!ONLY.test(info.project.name), 'só celular e desktop'); });

  test('falha ao carregar mostra aviso com "Tentar de novo" (e volta a funcionar)', async ({ page }) => {
    let block = true;
    await asAdmin(page);
    await page.route(/\/assets\/admin-.*\.js$/, (r) => (block ? r.abort() : r.continue()));
    await page.goto('/admin');
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar');
    block = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator('.hub-row').first()).toBeVisible();
  });

  test('página de privacidade abre a partir do acervo', async ({ page, errors }) => {
    await openAcervo(page);
    await page.getByRole('link', { name: 'Privacidade e termos' }).click();
    await expect(page.getByRole('heading', { name: 'Privacidade e termos' })).toBeVisible();
    void errors;
  });
});
