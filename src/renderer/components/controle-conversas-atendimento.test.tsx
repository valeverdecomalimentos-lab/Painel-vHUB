import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ControleConversasAtendimento } from './controle-conversas-atendimento';

const CONVERSA = {
  contatoId: '5511999999999',
  estado: 'aguardando_humano' as const,
  ultimaInteracaoEmMs: 1000,
  ultimaEntradaEmMs: 2000,
};
afterEach(() => {
  vi.restoreAllMocks();
});

it('exige confirmação individual e recupera a lista sem enviar teste WhatsApp', async () => {
  vi.spyOn(window.painel.atendimento, 'conversasSuspensas')
    .mockResolvedValueOnce({ ok: true, valor: [CONVERSA] })
    .mockResolvedValue({ ok: true, valor: [] });
  const retomar = vi
    .spyOn(window.painel.atendimento, 'retomarBot')
    .mockResolvedValue({ ok: true, valor: { retomadaEmMs: 3000 } });
  const enviar = vi.spyOn(window.painel.whatsapp, 'enviarTeste');
  render(<ControleConversasAtendimento />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retomar bot' }));
  expect(retomar).not.toHaveBeenCalled();
  expect(screen.getByRole('group', { name: 'Confirmar retomada' })).toHaveTextContent(
    '5511999999999',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar retomada do bot' }));
  await waitFor(() => {
    expect(retomar).toHaveBeenCalledExactlyOnceWith({
      contatoId: CONVERSA.contatoId,
      ultimaInteracaoEmMs: 1000,
      confirmado: true,
    });
  });
  expect(await screen.findByText('Nenhuma conversa suspensa.')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Nenhuma mensagem foi enviada agora');
  expect(enviar).not.toHaveBeenCalled();
});

it('permite cancelar a retomada sem modificar a conversa', async () => {
  vi.spyOn(window.painel.atendimento, 'conversasSuspensas').mockResolvedValue({
    ok: true,
    valor: [CONVERSA],
  });
  const retomar = vi.spyOn(window.painel.atendimento, 'retomarBot');
  render(<ControleConversasAtendimento />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retomar bot' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByRole('group', { name: 'Confirmar retomada' })).not.toBeInTheDocument();
  expect(retomar).not.toHaveBeenCalled();
});

it('informa falha de carregamento e permite consultar de novo', async () => {
  vi.spyOn(window.painel.atendimento, 'conversasSuspensas')
    .mockRejectedValueOnce(new Error('falha'))
    .mockResolvedValue({ ok: true, valor: [] });
  render(<ControleConversasAtendimento />);
  expect(await screen.findByRole('status')).toHaveTextContent('Não foi possível consultar');
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar conversas' }));
  expect(await screen.findByText('Nenhuma conversa suspensa.')).toBeVisible();
});
