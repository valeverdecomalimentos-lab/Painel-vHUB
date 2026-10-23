import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import { encerrarApp, launchApp } from './launch-app';

let app: ElectronApplication;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  app = await launchApp();
});
test.afterAll(async () => {
  await encerrarApp(app);
});

test('salva perfil com logo raster e recupera identidade pela ponte real', async () => {
  const window = await app.firstWindow();
  const pasta = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(pasta).toContain('vhub-e2e-');
  const caminho = join(pasta, 'logo-teste.png');
  await writeFile(
    caminho,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  await app.evaluate(({ dialog }, arquivo) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [arquivo] });
  }, caminho);
  await window.getByRole('button', { name: 'Configurações', exact: true }).click();
  await window.getByLabel('Nome da loja', { exact: true }).fill('Loja de Teste');
  await window.getByLabel('Telefone da loja').fill('(11) 99999-9999');
  await window.getByLabel('Endereço da loja').fill('Rua Exemplo, 10');
  await window.getByLabel('Mensagem no rodapé impresso').fill('Obrigada pela preferência!');
  await window.getByRole('button', { name: 'Importar logo' }).click();
  await expect(window.getByAltText('Prévia da logo da loja')).toBeVisible();
  expect(
    await window
      .getByAltText('Prévia da logo da loja')
      .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
  ).toBe(true);
  await window.getByRole('button', { name: 'Aparência', exact: true }).click();
  await window.getByText('Verde', { exact: true }).click();
  await window.getByRole('button', { name: 'Salvar perfil e aparência' }).click();
  await expect(window.getByRole('status')).toContainText('Perfil e aparência salvos');
  await window.reload();
  await expect(window.locator('header[aria-label="Cabeçalho do painel"]')).toContainText(
    'Loja de Teste',
  );
  await expect(window.getByAltText('Logo da loja', { exact: true })).toBeVisible();
  await window.getByRole('button', { name: 'Configurações', exact: true }).click();
  await expect(window.getByLabel('Telefone da loja')).toHaveValue('(11) 99999-9999');
  await window.getByRole('button', { name: 'Aparência', exact: true }).click();
  await expect(window.getByRole('radio', { name: 'Verde', exact: true })).toBeChecked();
});

test('salva, troca e remove impressora por perfil real sem imprimir', async () => {
  await app.evaluate(({ BrowserWindow }) => {
    for (const janela of BrowserWindow.getAllWindows()) {
      janela.webContents.getPrintersAsync = () =>
        Promise.resolve([
          { name: 'FILA_COZINHA', displayName: 'Cozinha sintética', description: '', options: {} },
          { name: 'FILA_BALCAO', displayName: 'Balcão sintético', description: '', options: {} },
        ]);
    }
  });
  const janela = await app.firstWindow();
  await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
  await janela.getByRole('button', { name: 'Perfil da loja', exact: true }).click();
  await janela.getByRole('button', { name: 'Buscar / atualizar impressoras' }).click();
  await janela
    .getByRole('option', { name: 'Cozinha sintética · FILA_COZINHA' })
    .waitFor({ state: 'attached' });
  const seletor = janela.getByLabel('Impressora para comandas e cardápio');
  for (const nome of ['FILA_COZINHA', 'FILA_BALCAO', '']) {
    if (nome) await janela.getByRole('button', { name: 'Buscar / atualizar impressoras' }).click();
    await seletor.selectOption(nome);
    await janela.getByRole('button', { name: 'Salvar perfil e aparência' }).click();
    await expect(janela.getByRole('status')).toContainText('Perfil e aparência salvos');
    await janela.reload();
    await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
    await expect(seletor).toHaveValue(nome);
  }
});

test('publica slots diários editáveis, preserva escolhas e mostra identidade na prévia', async () => {
  const info = test.info();
  const window = await app.firstWindow();
  await window.getByRole('button', { name: 'Cardápio', exact: true }).click();
  await expect(window.getByRole('button', { name: 'Adicionar prato' })).toBeEnabled();
  const data = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  await window.getByLabel('Data do cardápio', { exact: true }).fill(data);
  await window.getByRole('button', { name: 'Adicionar prato' }).click();
  await window.getByLabel('Nome do prato 1', { exact: true }).fill('Bisteca suína');
  await window.getByLabel('Inclui guarnição no prato 1').check();
  await window.getByLabel('Opções de guarnição do prato 1 — opção 1', { exact: true }).fill('Purê');
  await window
    .getByLabel('Opções de guarnição do prato 1 — opção 2', { exact: true })
    .fill('Pirão');
  await window.getByLabel('Opções de salada do prato 1 — opção 1', { exact: true }).fill('Verde');
  await window
    .getByLabel('Opções de salada do prato 1 — opção 2', { exact: true })
    .fill('Tropical');
  await window.keyboard.press('Escape');
  await window.getByRole('button', { name: 'Publicar cardápio do dia' }).click();
  await expect(window.getByRole('status')).toContainText('Atendimento automático configurado');
  await window.reload();
  await window.getByRole('button', { name: 'Cardápio', exact: true }).click();
  await window.getByRole('button', { name: 'Editar prato 1: Bisteca suína' }).click();
  await expect(window.getByLabel('Nome do prato 1', { exact: true })).toHaveValue('Bisteca suína');
  await expect(
    window.getByLabel('Opções de guarnição do prato 1 — opção 1', { exact: true }),
  ).toHaveValue('Purê');
  await expect(
    window.getByLabel('Opções de guarnição do prato 1 — opção 2', { exact: true }),
  ).toHaveValue('Pirão');
  await expect(
    window.getByLabel('Opções de salada do prato 1 — opção 2', { exact: true }),
  ).toHaveValue('Tropical');
  await window.keyboard.press('Escape');
  const previa = window.getByRole('complementary', { name: 'Prévia para impressão' });
  await expect(previa).toContainText('Loja de Teste');
  await expect(previa).toContainText('Rua Exemplo, 10');
  await expect(previa).toContainText('Purê ou Pirão');
  await expect(previa.getByAltText('Logo da loja no cardápio')).toBeVisible();
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setSize(1500, 950);
  });
  await window.screenshot({ path: info.outputPath('cardapio-desktop.png'), fullPage: true });
  await window.setViewportSize({ width: 750, height: 900 });
  expect(
    await window.evaluate(() => document.documentElement.scrollWidth <= globalThis.innerWidth),
  ).toBe(true);
  await window.screenshot({ path: info.outputPath('cardapio-compacto.png'), fullPage: true });
});
