import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';

describe('Configuração de atendimento', () => {
  it('permite salvar o nome operacional carregado pelo painel', async () => {
    const alterar = vi.fn();
    const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao').mockResolvedValueOnce({
      ok: true,
      valor: { configurada: true, nomeLoja: 'Loja Real' },
    });
    render(<ConfiguracaoAtendimento nomeLoja="Loja Real" onChangeNomeLoja={alterar} />);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));

    await waitFor(() => {
      expect(salvar).toHaveBeenCalledWith({ nomeLoja: 'Loja Real' });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Atendimento automático configurado');
  });
});
