import { expect, test } from '@playwright/test';
import { encerrarApp, launchApp } from './launch-app';
import { pedidosVisuais } from './dados-hierarquia-visual';

test('cozinha compacta mostra seis quentinhas, impressão direta e rascunhos separados', async () => {
  const app = await launchApp();
  try {
    const janela = await app.firstWindow();
    const base = pedidosVisuais[1];
    const rascunho = pedidosVisuais[0];
    const item = base?.pedido.itens[0];
    if (!base || !rascunho || !item) throw new Error('Dados sintéticos indisponíveis.');
    const recebido = {
      ...base,
      pedido: {
        ...base.pedido,
        recebidoNaPrevia: true as const,
        estado: 'aprovado' as const,
        somenteQuentinhas: true as const,
        itens: [
          'Frango grelhado',
          'Frango grelhado',
          'Bisteca suína',
          'Peixe',
          'Carne assada',
          'Frango grelhado',
        ].map((nome, indice) => ({
          ...item,
          quantidade: 1,
          prato: {
            ...item.prato,
            id: `prato-${String(indice)}`,
            nome,
            opcoesGuarnicao: ['Batata frita', 'Aipim'],
            opcoesSalada: ['Verde', 'Mista'],
          },
          guarnicao: indice % 2 ? 'Aipim' : 'Batata frita',
          salada: indice % 2 ? 'Mista' : 'Verde',
          observacoes: indice === 2 ? 'Feijão separado' : '',
        })),
      },
    };
    const conferencia = {
      ...recebido,
      pedido: {
        ...recebido.pedido,
        id: 'pedido-conferencia',
        estado: 'aguardando_revisao' as const,
        requerAtendente: true as const,
      },
    };
    await app.evaluate(
      ({ ipcMain }, dados) => {
        ipcMain.removeHandler('atendimento:pedidos:listar');
        ipcMain.handle('atendimento:pedidos:listar', (_evento, consulta: { grupo: string }) => ({
          ok: true,
          valor:
            consulta.grupo === 'cozinha'
              ? [dados.recebido]
              : consulta.grupo === 'conferencia'
                ? [dados.conferencia]
                : consulta.grupo === 'rascunhos'
                  ? [dados.rascunho]
                  : [],
        }));
        ipcMain.removeHandler('atendimento:pedido:imprimir');
        ipcMain.handle('atendimento:pedido:imprimir', () => ({
          ok: true,
          valor: { estado: 'cancelada' },
        }));
      },
      { recebido, conferencia, rascunho },
    );
    await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
    await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
    const cartao = janela.locator('.cartao-pedido');
    await expect(cartao).toHaveCount(1);
    await expect(cartao.getByRole('button')).toHaveCount(1);
    await expect(janela.getByText('6 quentinhas · 6 itens')).toBeVisible();
    await expect(
      janela.getByRole('list', { name: 'Quentinhas do pedido' }).getByRole('listitem'),
    ).toHaveCount(6);
    await expect(janela.getByText('Linha do tempo do pedido')).toHaveCount(0);
    await janela.screenshot({ path: 'test-results/cozinha-compacta.png', fullPage: true });
    await janela.setViewportSize({ width: 750, height: 900 });
    expect(
      await janela.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      ),
    ).toBe(true);
    await janela.setViewportSize({ width: 1600, height: 950 });
    await janela.getByRole('button', { name: 'Imprimir comanda', exact: true }).click();
    await expect(janela.getByText('Impressão cancelada.')).toBeVisible();
    await cartao.getByText('Mais ações', { exact: true }).click();
    await cartao.getByRole('button', { name: 'Editar pedido', exact: true }).click();
    await expect(janela.getByRole('dialog', { name: 'Editar pedido', exact: true })).toBeVisible();
    await janela.getByRole('button', { name: 'Descartar edição' }).click();
    await expect(janela.getByRole('dialog')).toHaveCount(0);
    await expect(cartao.getByRole('button', { name: 'Editar pedido', exact: true })).toBeFocused();
    await janela.getByRole('button', { name: 'Conferência', exact: true }).click();
    await expect(janela.getByText('Conferência obrigatória', { exact: true })).toBeVisible();
    await expect(janela.getByRole('button', { name: 'Aprovar pedido para cozinha' })).toBeVisible();
    await expect(janela.getByRole('button', { name: 'Imprimir comanda', exact: true })).toHaveCount(
      0,
    );
    await janela.getByRole('button', { name: 'Histórico', exact: true }).click();
    await expect(
      janela.getByText('Nenhum pedido concluído ou cancelado nesta loja.'),
    ).toBeVisible();
    await janela.getByRole('button', { name: 'Rascunhos', exact: true }).click();
    await expect(janela.getByText('Em montagem', { exact: true })).toBeVisible();
    await expect(
      janela.getByRole('button', { name: 'Imprimir rascunho para cozinha' }),
    ).toBeVisible();
  } finally {
    await encerrarApp(app);
  }
});
