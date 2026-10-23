import { expect, test } from '@playwright/test';
import type { PainelApi } from '../../src/contracts/painel-api';
import { encerrarApp, launchApp } from './launch-app';

test('slots compactos priorizam ativos, abrem edição acessível e preservam ordem publicada', async () => {
  const app = await launchApp();
  try {
    const janela = await app.firstWindow();
    await janela.evaluate(async () => {
      const data = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
        new Date(),
      );
      const painel = (window as unknown as { painel: PainelApi }).painel;
      const resultado = await painel.atendimento.salvarConfiguracao({
        nomeLoja: 'Loja sintética',
        publicacaoCardapio: {
          data,
          opcoesPedidos: '',
          mensagemAposConfirmacao: 'Quer suco?',
          pratos: Array.from({ length: 10 }, (_v, indice) => ({
            id: `prato-${String(indice)}`,
            nome: `Prato ${String(indice + 1)}`,
            publicado: [1, 4, 6].includes(indice),
            acompanhamentos: ['Arroz'],
            incluiGuarnicao: true,
            opcoesGuarnicao: ['Batata', 'Aipim'],
            opcoesSalada: ['Verde', 'Mista'],
          })),
        },
      });
      if (!resultado.ok) throw new Error(resultado.erro.mensagem);
    });
    await janela.getByRole('button', { name: 'Cardápio', exact: true }).click();
    const cartoes = janela.getByLabel('Slots do cardápio').getByRole('article');
    await expect(cartoes).toHaveCount(10);
    await expect(cartoes.first()).toHaveAttribute('aria-label', 'Slot 2');
    await expect(janela.getByLabel('Nome do prato 2', { exact: true })).toHaveCount(0);
    await janela.getByRole('button', { name: 'Editar prato 2: Prato 2', exact: true }).click();
    const dialogo = janela.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await janela.getByLabel('Nome do prato 2', { exact: true }).fill('Frango grelhado');
    await janela.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await expect(
      janela.getByRole('button', { name: 'Editar prato 2: Frango grelhado', exact: true }),
    ).toBeFocused();
    await janela.screenshot({ path: 'test-results/cartoes-cardapio.png', fullPage: true });
    await janela.getByLabel('Publicar prato 3', { exact: true }).check();
    await janela.getByRole('button', { name: 'Publicar cardápio do dia' }).click();
    const salvo = await janela.evaluate(() =>
      (window as unknown as { painel: PainelApi }).painel.atendimento.configuracao(),
    );
    expect(salvo.ok && salvo.valor.publicacaoCardapio?.pratos?.[1]?.nome).toBe('Frango grelhado');
    await janela.setViewportSize({ width: 1024, height: 720 });
    await janela
      .getByRole('button', { name: 'Editar prato 2: Frango grelhado', exact: true })
      .click();
    expect(await janela.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true,
    );
    await janela.screenshot({ path: 'test-results/cardapio-compacto.png', fullPage: true });
  } finally {
    await encerrarApp(app);
  }
});
