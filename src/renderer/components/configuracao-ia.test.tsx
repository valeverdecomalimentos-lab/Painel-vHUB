import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfiguracaoIa } from './configuracao-ia';

const ESTADO = {
  protecaoDisponivel: true,
  gemini: { configurada: false, atualizadaEm: null },
  openai: { configurada: false, atualizadaEm: null },
} as const;

afterEach(() => vi.restoreAllMocks());

describe('Configuração de IA', () => {
  it('salva chave sem manter o segredo visível ou devolvê-lo no estado', async () => {
    vi.spyOn(window.painel.configuracaoIa, 'status').mockResolvedValue({ ok: true, valor: ESTADO });
    const salvar = vi.spyOn(window.painel.configuracaoIa, 'salvar').mockResolvedValue({
      ok: true,
      valor: { ...ESTADO, gemini: { configurada: true, atualizadaEm: '2026-09-30T12:00:00Z' } },
    });
    render(<ConfiguracaoIa />);
    const entrada = await screen.findByLabelText('API key Gemini');
    fireEvent.change(entrada, { target: { value: 'segredo-gemini' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar chave Gemini' }));

    expect(await screen.findByText('Chave Gemini protegida neste computador.')).toBeVisible();
    expect(salvar).toHaveBeenCalledWith({ provedor: 'gemini', chave: 'segredo-gemini' });
    expect(entrada).toHaveValue('');
    expect(screen.getByText('Configurada')).toBeVisible();
    expect(screen.queryByDisplayValue('segredo-gemini')).not.toBeInTheDocument();
  });

  it('bloqueia entrada quando a proteção do sistema não está disponível', async () => {
    vi.spyOn(window.painel.configuracaoIa, 'status').mockResolvedValue({
      ok: true,
      valor: { ...ESTADO, protecaoDisponivel: false },
    });
    render(<ConfiguracaoIa />);

    expect(await screen.findByLabelText('API key OpenAI / GPT')).toBeDisabled();
    expect(
      screen.getAllByText(/proteção de credenciais do Windows não está disponível/),
    ).toHaveLength(2);
  });
});
