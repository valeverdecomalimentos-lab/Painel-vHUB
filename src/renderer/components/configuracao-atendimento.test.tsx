import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';

afterEach(() => {
  vi.restoreAllMocks();
});
it('exige data para publicar conteúdo e salva as regras de pedidos editadas pelo operador', async () => {
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
  render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={vi.fn()} />);
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeEnabled();
  });
  fireEvent.change(screen.getByLabelText('Opções e regras de pedidos do dia'), {
    target: { value: 'QT com fritas ou aipim; suco de jarra somente local' },
  });
  expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Data do cardápio e das opções'), {
    target: { value: '2026-10-10' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        publicacaoCardapio: {
          data: '2026-10-10',
          opcoesPedidos: 'QT com fritas ou aipim; suco de jarra somente local',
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
    expect(screen.getByText(/Bom dia, seja bem-vindo!\s*1 - Cardápio fresquinho/)).toBeVisible();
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
  fireEvent.change(screen.getByLabelText('Data do cardápio e das opções'), {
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
