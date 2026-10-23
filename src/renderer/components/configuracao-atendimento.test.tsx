import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';

afterEach(() => {
  vi.restoreAllMocks();
});
it('exige data para publicar conteúdo e direciona a orientação interna para a configuração da IA', async () => {
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
  render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={vi.fn()} />);
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeEnabled();
  });
  expect(screen.queryByLabelText('Opções e regras de pedidos do dia')).not.toBeInTheDocument();
  expect(screen.getByText(/A orientação da IA fica em Configurações/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Data do cardápio'), {
    target: { value: '2026-10-10' },
  });
  fireEvent.change(screen.getByLabelText('Continuação após a confirmação do pedido'), {
    target: { value: 'Também temos suco natural. Quer acrescentar algum?' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        publicacaoCardapio: {
          data: '2026-10-10',
          opcoesPedidos: '',
          mensagemAposConfirmacao: 'Também temos suco natural. Quer acrescentar algum?',
        },
      }),
    );
  });
});

describe('Editor do menu de atendimento', () => {
  it('edita saudação e opções com prévia e salva a personalização', async () => {
    const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
    render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText('Saudação personalizada'), {
      target: { value: 'Bom dia, seja bem-vindo!' },
    });
    fireEvent.change(screen.getByLabelText('1 — Cardápio'), {
      target: { value: 'Cardápio fresquinho' },
    });
    expect(
      screen.getByText(/Bom dia, seja bem-vindo!\s*\*1 - Cardápio fresquinho\*/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));
    await waitFor(() => {
      expect(salvar).toHaveBeenCalledWith(
        expect.objectContaining({
          saudacao: 'Bom dia, seja bem-vindo!',
          rotulos: { cardapio: 'Cardápio fresquinho' },
        }),
      );
    });
  });

  it('não permite sobrescrever configuração se a leitura falhar', async () => {
    vi.spyOn(window.painel.atendimento, 'configuracao').mockRejectedValueOnce(
      new Error('falha IPC'),
    );
    const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
    render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={vi.fn()} />);
    expect(await screen.findByRole('status')).toHaveTextContent('Não foi possível carregar o menu');
    expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeDisabled();
    expect(salvar).not.toHaveBeenCalled();
  });
});

it('permite salvar o nome operacional carregado pelo painel', async () => {
  const alterar = vi.fn();
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao').mockResolvedValueOnce({
    ok: true,
    valor: { configurada: true, nomeLoja: 'Loja Real' },
  });
  render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={alterar} />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));

  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith({
      cardapioImagem: null,
      cardapioTexto: '',
      publicacaoCardapio: null,
      nomeLoja: 'Loja Real',
      saudacao: '',
      rotulos: {},
    });
  });
  expect(screen.getByRole('status')).toHaveTextContent('Atendimento automático configurado');
});

it('importa, pré-visualiza e inclui a imagem ao salvar o cardápio', async () => {
  vi.spyOn(window.painel.atendimento, 'importarImagemCardapio').mockResolvedValueOnce({
    ok: true,
    valor: {
      arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
      nomeArquivo: 'cardapio.png',
      previewDataUrl: 'data:image/png;base64,AA==',
    },
  });
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao').mockResolvedValueOnce({
    ok: true,
    valor: { configurada: true, nomeLoja: 'Loja Real' },
  });
  render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={vi.fn()} />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Importar imagem' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Importar imagem' }));
  await screen.findByAltText('Prévia do cardápio');
  fireEvent.change(screen.getByLabelText('Cardápio do dia'), {
    target: { value: 'Pratos do dia' },
  });
  fireEvent.change(screen.getByLabelText('Data do cardápio'), {
    target: { value: '2026-10-10' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));

  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith({
      cardapioImagem: {
        arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
        nomeArquivo: 'cardapio.png',
      },
      cardapioTexto: 'Pratos do dia',
      publicacaoCardapio: { data: '2026-10-10', opcoesPedidos: '' },
      nomeLoja: 'Loja Real',
      saudacao: '',
      rotulos: {},
    });
  });
});

it('edita e remove slots com escolhas de guarnição e salada antes de publicar', async () => {
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
  render(<ConfiguracaoAtendimento nomeLoja="Loja" onChangeNomeLoja={vi.fn()} area="cardapio" />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Adicionar prato' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar prato' }));
  expect(screen.getByRole('button', { name: 'Publicar cardápio do dia' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Nome do prato 1'), {
    target: { value: 'Bisteca suína' },
  });
  fireEvent.change(screen.getByLabelText('Data do cardápio'), {
    target: { value: '2026-10-11' },
  });
  fireEvent.click(screen.getByLabelText('Inclui guarnição no prato 1'));
  fireEvent.change(screen.getByLabelText('Opções de guarnição do prato 1 — opção 1'), {
    target: { value: 'Purê' },
  });
  fireEvent.change(screen.getByLabelText('Opções de guarnição do prato 1 — opção 2'), {
    target: { value: 'Pirão' },
  });
  expect(screen.getByLabelText('Opções de guarnição do prato 1 — opção 2')).toHaveValue('Pirão');
  fireEvent.change(screen.getByLabelText('Opções de salada do prato 1 — opção 1'), {
    target: { value: '' },
  });
  expect(screen.getByRole('button', { name: 'Publicar cardápio do dia' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Opções de salada do prato 1 — opção 1'), {
    target: { value: 'Verde' },
  });
  fireEvent.change(screen.getByLabelText('Opções de salada do prato 1 — opção 2'), {
    target: { value: 'Tropical' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Publicar cardápio do dia' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        publicacaoCardapio: expect.objectContaining({
          pratos: [
            expect.objectContaining({
              nome: 'Bisteca suína',
              incluiGuarnicao: true,
              opcoesGuarnicao: ['Purê', 'Pirão'],
              opcoesSalada: ['Verde', 'Tropical'],
            }),
          ],
        }) as unknown,
      }),
    );
  });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Remover prato 1' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Remover prato 1' }));
  expect(screen.queryByLabelText('Nome do prato 1')).not.toBeInTheDocument();
});
