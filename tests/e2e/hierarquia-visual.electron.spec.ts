import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { AxeResults } from 'axe-core';
import { encerrarApp, launchApp } from './launch-app';
import {
  clientesVisuais,
  pedidosVisuais,
  produtosVisuais,
  snapshotVisual,
} from './dados-hierarquia-visual';

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core'), 'utf8');
let app: ElectronApplication;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  app = await launchApp();
  await app.firstWindow();
  await app.evaluate(
    ({ ipcMain }, dados) => {
      const substituir = (canal: string, resposta: unknown): void => {
        ipcMain.removeHandler(canal);
        ipcMain.handle(canal, () => ({ ok: true, valor: resposta }));
      };
      substituir('integracoes:consumer:listar-clientes', {
        registros: dados.clientes,
        snapshot: dados.snapshot,
      });
      substituir('integracoes:consumer:listar-produtos', {
        registros: dados.produtos,
        snapshot: dados.snapshot,
      });
      ipcMain.removeHandler('integracoes:consumer:obter-perfil-cliente');
      ipcMain.handle('integracoes:consumer:obter-perfil-cliente', (_evento, id: number) => ({
        ok: true,
        valor: {
          cliente: dados.clientes.find((cliente) => cliente.id === id),
          snapshot: dados.snapshot,
          compras: [
            {
              id: 21,
              fechadoEm: dados.snapshot.extraidoEm,
              valorTotal: 42.5,
              itens: [{ nomeProduto: 'Banana', produtoId: 1, quantidade: 2 }],
            },
          ],
          movimentacoesConta: [],
        },
      }));
      ipcMain.removeHandler('atendimento:pedidos:listar');
      ipcMain.handle('atendimento:pedidos:listar', (_evento, consulta: { grupo?: string }) => ({
        ok: true,
        valor: dados.pedidos.filter((item) => {
          const encerrado = item.concluidoEmMs !== undefined || item.pedido.estado === 'cancelado';
          if (consulta.grupo === 'concluidos') return encerrado;
          return (
            !encerrado &&
            (consulta.grupo === 'rascunhos'
              ? item.pedido.estado === 'rascunho'
              : item.pedido.estado !== 'rascunho')
          );
        }),
      }));
    },
    {
      clientes: clientesVisuais,
      produtos: produtosVisuais,
      pedidos: pedidosVisuais,
      snapshot: snapshotVisual,
    },
  );
});
test.afterAll(async () => {
  await encerrarApp(app);
});

async function verificarContraste(janela: Page): Promise<void> {
  await janela.evaluate(axeSource);
  const resultados = await janela.evaluate(async () => {
    const axe = (
      globalThis as unknown as {
        axe: { run: (contexto: unknown, opcoes: unknown) => Promise<AxeResults> };
      }
    ).axe;
    return axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
    });
  });
  const falhas = resultados.violations.filter(
    (falha) => falha.impact === 'serious' || falha.impact === 'critical',
  );
  expect(
    falhas.map((falha) => ({ regra: falha.id, elementos: falha.nodes.map((no) => no.target) })),
  ).toEqual([]);
}

for (const tema of ['claro', 'escuro']) {
  for (const paleta of ['neutra', 'verde', 'azul']) {
    test(`clientes e pedidos legíveis: ${tema}, paleta ${paleta}`, async () => {
      const janela = await app.firstWindow();
      await janela.locator('[data-paleta]').waitFor();
      await janela.evaluate(
        ({ tema, paleta }) => {
          document.documentElement.classList.toggle('dark', tema === 'escuro');
          document.querySelector('[data-paleta]')?.setAttribute('data-paleta', paleta);
        },
        { tema, paleta },
      );
      await janela.getByRole('button', { name: 'Clientes', exact: true }).click();
      const botoes = janela.getByRole('button', { name: 'Ver perfil' });
      await expect(botoes).toHaveCount(3);
      const fundos = await janela
        .locator('.cartao-cliente')
        .evaluateAll((itens) => itens.map((item) => getComputedStyle(item).backgroundColor));
      expect(fundos[0]).not.toBe(fundos[1]);
      await botoes.nth(1).focus();
      await janela.keyboard.press('Enter');
      await expect(
        janela
          .getByRole('complementary', { name: 'Perfil do cliente' })
          .getByRole('heading', { name: 'Bruna Sintética' }),
      ).toBeVisible();
      await expect(
        janela.getByRole('dialog', { name: 'Perfil completo do cliente' }),
      ).toBeVisible();
      await verificarContraste(janela);
      if (paleta === 'neutra')
        await janela.screenshot({ path: `test-results/clientes-${tema}.png`, fullPage: true });
      await janela.keyboard.press('Escape');
      await expect(botoes.nth(1)).toBeFocused();
      await expect(botoes.nth(1)).toHaveCSS('outline-style', 'solid');
      await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
      await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
      await expect(janela.locator('.cartao-pedido')).toHaveCount(2);
      const cores = await janela
        .locator('.cabecalho-pedido')
        .evaluateAll((itens) => itens.map((item) => getComputedStyle(item).backgroundColor));
      expect(new Set(cores).size).toBe(2);
      await expect(janela.locator('.observacao-destacada').first()).toHaveCSS('font-weight', '600');
      await verificarContraste(janela);
      if (paleta === 'neutra')
        await janela.screenshot({ path: `test-results/pedidos-${tema}.png`, fullPage: true });
      await janela.getByRole('button', { name: 'Concluídos', exact: true }).click();
      await expect(janela.locator('.cartao-pedido[data-situacao="concluido"]')).toHaveCount(1);
      await expect(janela.locator('.cartao-pedido[data-situacao="cancelado"]')).toHaveCount(1);
      await verificarContraste(janela);
      await janela.getByRole('button', { name: 'Produtos', exact: true }).click();
      await expect(janela.getByRole('cell', { name: /Banana/ })).toBeVisible();
      await verificarContraste(janela);
    });
  }
}

test('perfis e comandas reorganizam em janela estreita e zoom de 200%', async () => {
  const janela = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(750, 900);
    BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(2);
  });
  await janela.getByRole('button', { name: 'Clientes', exact: true }).click();
  await janela.getByRole('button', { name: 'Ver perfil' }).last().click();
  await expect(janela.getByRole('complementary', { name: 'Perfil do cliente' })).toBeVisible();
  expect(
    await janela.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);
  expect(await janela.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(
    true,
  );
  await janela.keyboard.press('Escape');
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await expect(janela.locator('.cartao-pedido')).toHaveCount(2);
  expect(
    await janela.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);
  await janela.screenshot({ path: 'test-results/pedidos-zoom-200.png', fullPage: true });
});
