import { KEY } from './mockapi';
import { test, expect, asAdmin, openAcervo, slot, type Page } from './helpers';

const hub = (page: Page) => page.getByTestId('hub');
const row = (page: Page, text: string) => hub(page).locator('.hub-row', { hasText: text });
const dialog = (page: Page) => page.locator('dialog[open]');
/** No celular o rodapé some enquanto um campo está em foco (teclado aberto): sai do campo, como o "✓" do teclado. */
const done = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
const stored = (page: Page) => page.evaluate(() => sessionStorage.getItem('minha-bancada.admin-key'));

test.describe('Painel: chave de admin @flow', () => {
  test('pede a chave, recusa a errada, guarda a certa só no navegador e "Sair" esquece', async ({ page, errors }) => {
    await page.goto('/admin');
    const key = page.getByTestId('admin-key');
    await expect(key).toBeVisible();
    await expect(key).toHaveAttribute('type', 'password');
    const enter = page.getByRole('button', { name: 'Entrar' });
    await enter.click();
    await expect(page.locator('.login [role=alert]')).toHaveText('Digite a chave.');
    await key.fill('chave-errada');
    await enter.click();
    await expect(page.locator('.login [role=alert]')).toHaveText('A chave de admin não confere.');
    expect(await stored(page)).toBeNull();
    await key.fill(KEY);
    await enter.click();
    await expect(hub(page)).toBeVisible();
    expect(await stored(page)).toBe(KEY);
    await page.reload();
    await expect(hub(page)).toBeVisible();
    await page.getByTestId('admin-out').click();
    await expect(page).toHaveURL(/\/$/);
    expect(await stored(page)).toBeNull();
    void errors;
  });

  test('chave trocada no servidor: a gravação recusada volta para a tela da chave', async ({ page, errors }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); sessionStorage.setItem('minha-bancada.admin-key', 'antiga'); } });
    await page.goto('/admin');
    // sem conferir a chave ao abrir, o painel aparece; a primeira gravação é recusada
    const gate = page.getByTestId('admin-key');
    // espera a página decidir (painel ou chave) antes de escolher o caminho
    await expect(gate.or(page.getByTestId('hub'))).toBeVisible();
    if (!(await gate.isVisible())) {
      await row(page, 'Trovão').getByTestId('box-more').click();
      await dialog(page).getByTestId('toggle-published').click();
    }
    await expect(gate).toBeVisible();
    expect(await stored(page)).toBeNull();
    void errors;
  });
});

test.describe('Painel: caixas @flow', () => {
  test.beforeEach(async ({ page }) => { await asAdmin(page); });

  test('lista as caixas com contagem de cartas e o rascunho marcado', async ({ page, errors }) => {
    await page.goto('/admin');
    await expect(page.getByTestId('hub-list').locator('.hub-row')).toHaveCount(5);
    await expect(hub(page).locator('.hub-count')).toHaveText('5 caixas · 9 cartas');
    await expect(row(page, 'Trovão')).toContainText('6 cartas');
    await expect(row(page, 'Rascunho').locator('.badge')).toHaveText('Rascunho');
    await expect(row(page, 'Abismo').locator('.badge')).toHaveText('Na bancada');
    void errors;
  });

  test('cria uma caixa com prévia 3D, endereço automático e já na bancada', async ({ page, api, errors }) => {
    await page.goto('/admin');
    await page.getByTestId('hub-new').locator('visible=true').click();
    await expect(page).toHaveURL(/\/admin\/caixa\/nova$/);
    await expect(page.getByRole('heading', { name: 'Nova caixa' })).toBeVisible();
    await expect(page.getByTestId('box-preview')).toHaveAttribute('data-ready', '1', { timeout: 30_000 });
    await page.getByTestId('box-save').click();
    await expect(page.locator('.ed [role=alert]')).toContainText('Dê um nome');
    await page.getByTestId('box-name').fill('Fogo Rápido');
    await expect(page.getByTestId('box-slug')).toHaveValue('fogo-rapido');
    await page.getByLabel('Largura').fill('75');
    await page.getByLabel('Etiquetas').fill('Fogo, competitivo, fogo');
    await page.getByTestId('box-published').check();
    await done(page);
    await page.getByTestId('box-save').click();
    await expect(hub(page)).toBeVisible();
    await expect(row(page, 'Fogo Rápido').locator('.badge')).toHaveText('Na bancada');
    const b = api.boxes.find((x) => x.slug === 'fogo-rapido')!;
    expect(b).toMatchObject({ name: 'Fogo Rápido', widthMm: 75, heightMm: 96, depthMm: 40, tags: ['fogo', 'competitivo'], published: true });
    await openAcervo(page, '/', 7);
    await expect(slot(page, 'fogo-rapido')).toBeVisible();
    void errors;
  });

  test('edita uma caixa e avisa quando o endereço já existe', async ({ page, api, errors }) => {
    await page.goto('/admin');
    await row(page, 'Trovão').locator('.hub-main').click();
    await expect(page).toHaveURL(/\/admin\/caixa\/trovao$/);
    await expect(page.getByTestId('box-name')).toHaveValue('Trovão');
    await expect(page.getByLabel('Descrição')).toHaveValue('Miraidon e Pikachu para partidas rápidas.');
    await page.getByTestId('box-slug').fill('abismo');
    await done(page);
    await page.getByTestId('box-save').click();
    await expect(page.locator('.ed [role=alert]')).toContainText('Já existe');
    await page.getByTestId('box-slug').fill('trovao');
    await page.getByTestId('box-name').fill('Trovão II');
    await done(page);
    await page.getByTestId('box-save').click();
    await expect(row(page, 'Trovão II')).toBeVisible();
    expect(api.boxes.find((x) => x.slug === 'trovao')!.name).toBe('Trovão II');
    void errors;
  });

  test('depois de gravar no painel a bancada não mostra a vitrine guardada antiga', async ({ page, errors }) => {
    await openAcervo(page, '/', 6);
    await page.goto('/admin');
    await row(page, 'Trovão').getByTestId('box-more').click();
    await dialog(page).getByTestId('toggle-published').click();
    await expect(row(page, 'Trovão').locator('.badge')).toHaveText('Rascunho');
    await openAcervo(page, '/', 5);
    await expect(slot(page, 'trovao')).toHaveCount(0);
    void errors;
  });

  test('caixa que não existe mostra aviso e volta ao painel', async ({ page, errors }) => {
    await page.goto('/admin/caixa/nao-existe');
    await expect(page.getByRole('heading', { name: 'Caixa não encontrada' })).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao painel' }).click();
    await expect(hub(page)).toBeVisible();
    void errors;
  });

  test('tira da bancada, põe de volta e exclui com confirmação (as cartas ficam soltas)', async ({ page, api, errors }) => {
    await page.goto('/admin');
    await row(page, 'Trovão').getByTestId('box-more').click();
    await dialog(page).getByTestId('toggle-published').click();
    await expect(row(page, 'Trovão').locator('.badge')).toHaveText('Rascunho');
    await row(page, 'Trovão').getByTestId('box-more').click();
    await dialog(page).getByTestId('toggle-published').click();
    await expect(row(page, 'Trovão').locator('.badge')).toHaveText('Na bancada');
    await row(page, 'Trovão').getByTestId('box-more').click();
    await dialog(page).getByTestId('delete-box').click();
    await expect(dialog(page)).toContainText('As 6 cartas guardadas nela continuam na coleção, soltas.');
    await page.getByTestId('confirm-no').click();
    await expect(row(page, 'Trovão')).toBeVisible();
    await row(page, 'Trovão').getByTestId('box-more').click();
    await dialog(page).getByTestId('delete-box').click();
    await page.getByTestId('confirm-yes').click();
    await expect(row(page, 'Trovão')).toHaveCount(0);
    const trovaoId = '00000000-0000-4000-8000-000000000001';
    expect(api.items.some((i) => i.deckBoxId === trovaoId)).toBe(false);
    expect(api.items).toHaveLength(5);
    void errors;
  });
});

test.describe('Painel: cartas @flow', () => {
  test.beforeEach(async ({ page }) => { await asAdmin(page); });

  test('busca no catálogo e adiciona a carta direto numa caixa', async ({ page, api, errors }) => {
    await page.goto('/admin?aba=cartas');
    await expect(page.getByTestId('hub-list').locator('.hub-row')).toHaveCount(5);
    await page.getByTestId('hub-new').locator('visible=true').click();
    await page.getByTestId('card-search').fill('pika');
    const results = page.getByTestId('search-results');
    await expect(results.getByRole('button')).toHaveCount(2);
    await results.getByRole('button', { name: /Pikachu ex/ }).click();
    const form = page.locator('dialog[open] form.sheet-form');
    await expect(form.getByTestId('item-save')).toHaveText('Adicionar');
    await form.getByLabel('Quantidade').fill('3');
    await form.getByLabel('Idioma').fill('PT');
    await form.getByLabel('Caixa').selectOption({ label: 'Abismo' });
    await form.getByTestId('item-save').click();
    await expect(page.getByTestId('hub-list').locator('.hub-row')).toHaveCount(6);
    expect(api.items.at(-1)).toMatchObject({ quantity: 3, language: 'pt', deckBoxId: api.boxes.find((b) => b.slug === 'abismo')!.id });
    await expect(page.locator('.hub-row', { hasText: 'Pikachu ex ×3' }).locator('.badge')).toHaveText('Na caixa Abismo');
    void errors;
  });

  test('quantidade e idioma inválidos não saem do navegador', async ({ page, api, errors }) => {
    await page.goto('/admin?aba=cartas');
    await page.locator('.hub-row', { hasText: 'Charizard ex' }).locator('.hub-main').click();
    const form = page.locator('dialog[open] form.sheet-form');
    await form.getByLabel('Quantidade').fill('0');
    await form.getByTestId('item-save').click();
    await expect(form.locator('.field-err')).toHaveText('Quantidade de 1 a 9999.');
    await form.getByLabel('Quantidade').fill('2');
    await form.getByLabel('Idioma').fill('português');
    await form.getByTestId('item-save').click();
    await expect(form.locator('.field-err')).toContainText('Idioma com duas letras');
    expect(api.writes).toEqual([]);
    void errors;
  });

  test('guarda numa caixa, tira da caixa e exclui', async ({ page, api, errors }) => {
    await page.goto('/admin?aba=cartas');
    const charizard = () => page.locator('.hub-row', { hasText: 'Charizard ex' });
    await expect(charizard().locator('.badge')).toHaveText('Solta');
    await charizard().getByTestId('card-more').click();
    await dialog(page).getByTestId('store-item').click();
    await dialog(page).getByRole('button', { name: /Jardim/ }).click();
    await expect(charizard().locator('.badge')).toHaveText('Na caixa Jardim');
    await charizard().getByTestId('card-more').click();
    await dialog(page).getByTestId('take-out').click();
    await expect(charizard().locator('.badge')).toHaveText('Solta');
    await charizard().getByTestId('card-more').click();
    await dialog(page).getByTestId('delete-item').click();
    await page.getByTestId('confirm-yes').click();
    await expect(charizard()).toHaveCount(0);
    expect(api.items.some((i) => i.card.name === 'Charizard ex')).toBe(false);
    void errors;
  });

  test('atualizar preços pede confirmação', async ({ page, api, errors }) => {
    await page.goto('/admin?aba=cartas');
    await page.getByTestId('refresh-prices').click();
    await page.getByTestId('confirm-no').click();
    expect(api.writes).toEqual([]);
    await page.getByTestId('refresh-prices').click();
    await page.getByTestId('confirm-yes').click();
    await expect(page.getByText('Preços atualizados').first()).toBeVisible();
    expect(api.writes).toEqual(['POST /api/prices/refresh']);
    void errors;
  });
});

test('manifesto e ícones do app', async ({ request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.name).toBe('Minha bancada');
  for (const i of m.icons) expect((await request.get(i.src)).ok(), i.src).toBe(true);
});
