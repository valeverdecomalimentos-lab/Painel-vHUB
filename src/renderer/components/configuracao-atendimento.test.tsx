import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';

describe('Configuração de atendimento', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('permite salvar o nome operacional carregado pelo painel', async () => {
    const alterar = vi.fn();
    const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao').mockResolvedValueOnce({
      ok: true,
      valor: { configurada: true, nomeLoja: 'Loja Real' },
    });
    render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={alterar} />);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));

    await waitFor(() => {
      expect(salvar).toHaveBeenCalledWith({
        cardapioImagem: null,
        cardapioTexto: '',
        nomeLoja: 'Loja Real',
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

    fireEvent.click(screen.getByRole('button', { name: 'Importar imagem' }));
    await screen.findByAltText('Prévia do cardápio');
    fireEvent.change(screen.getByLabelText('Cardápio do dia'), {
      target: { value: 'Pratos do dia' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));

    await waitFor(() => {
      expect(salvar).toHaveBeenCalledWith({
        cardapioImagem: {
          arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
          nomeArquivo: 'cardapio.png',
        },
        cardapioTexto: 'Pratos do dia',
        nomeLoja: 'Loja Real',
      });
    });
  });
});
