import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstadoMonitorConsumer } from '@contracts/monitoramento-consumer';
import { AvisoValidadeConsumer, MonitoramentoConsumer } from './monitoramento-consumer';

const ESTADO: EstadoMonitorConsumer = {
  link: 'https://drive.google.com/drive/folders/pasta-teste',
  consultaFinanceiraHabilitada: true,
  verificadoEmMs: 1791633600000,
  backupRemotoEmMs: 1791633600000,
  backupImportadoEmMs: 1791633600000,
  validade: 'vigente',
  erro: null,
};
beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue((ESTADO.backupImportadoEmMs ?? 0) + 1000);
});
afterEach(() => {
  vi.restoreAllMocks();
});
describe('controle de fonte Consumer', () => {
  it('carrega fonte persistida e salva configuração explícita sem importar', async () => {
    vi.spyOn(window.painel.consumer, 'monitoramento').mockResolvedValue({
      ok: true,
      valor: ESTADO,
    });
    const salvar = vi
      .spyOn(window.painel.consumer, 'salvarMonitoramento')
      .mockResolvedValue({ ok: true, valor: { ...ESTADO, consultaFinanceiraHabilitada: false } });
    const importar = vi.spyOn(window.painel.consumer, 'importarSnapshot');
    render(<MonitoramentoConsumer />);
    const campo = screen.getByLabelText('Pasta do backup para acompanhamento diário');
    await waitFor(() => {
      expect(campo).toHaveValue(ESTADO.link);
    });
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Verificar atualização agora' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar acompanhamento diário' }));
    expect(await screen.findByText('Fonte e autorização salvas para esta loja.')).toBeVisible();
    expect(salvar).toHaveBeenCalledExactlyOnceWith({
      link: ESTADO.link,
      consultaFinanceiraHabilitada: false,
    });
    expect(importar).not.toHaveBeenCalled();
  });
  it('impede sobrescrever fonte quando o carregamento falha', async () => {
    vi.spyOn(window.painel.consumer, 'monitoramento').mockRejectedValue(new Error('falha'));
    render(<MonitoramentoConsumer />);
    expect(await screen.findByText(/Reabra a página antes de editar/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Salvar acompanhamento diário' })).toBeDisabled();
  });
  it('executa verificação manual e mostra data da origem separada da importação', async () => {
    vi.spyOn(window.painel.consumer, 'monitoramento').mockResolvedValue({
      ok: true,
      valor: ESTADO,
    });
    const verificar = vi
      .spyOn(window.painel.consumer, 'verificarAtualizacao')
      .mockResolvedValue({ ok: true, valor: { ...ESTADO, validade: 'vencido' } });
    render(<MonitoramentoConsumer />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Verificar atualização agora' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar atualização agora' }));
    expect(await screen.findByText(/Consultas financeiras bloqueadas/)).toBeVisible();
    expect(verificar).toHaveBeenCalledOnce();
  });
});
describe('aviso global de validade', () => {
  it.each(['vencido', 'data_desconhecida', 'data_futura'] as const)(
    'avisa sobre origem %s',
    async (validade) => {
      vi.spyOn(window.painel.consumer, 'monitoramento').mockResolvedValue({
        ok: true,
        valor: { ...ESTADO, validade },
      });
      render(<AvisoValidadeConsumer />);
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Consultas financeiras bloqueadas',
      );
    },
  );
  it('avisa quando o Drive tem backup mais novo que o importado', async () => {
    vi.spyOn(window.painel.consumer, 'monitoramento').mockResolvedValue({
      ok: true,
      valor: { ...ESTADO, backupRemotoEmMs: (ESTADO.backupImportadoEmMs ?? 0) + 1000 },
    });
    render(<AvisoValidadeConsumer />);
    expect(await screen.findByRole('alert')).toHaveTextContent('backup mais recente');
  });
  it('não avisa quando a projeção está vigente e não há erro nem nova origem', async () => {
    const obter = vi
      .spyOn(window.painel.consumer, 'monitoramento')
      .mockResolvedValue({ ok: true, valor: ESTADO });
    render(<AvisoValidadeConsumer />);
    await waitFor(() => {
      expect(obter).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it.each([
    { data: (ESTADO.backupImportadoEmMs ?? 0) - 49 * 60 * 60 * 1000, aviso: 'Atualize o backup' },
    { data: (ESTADO.backupImportadoEmMs ?? 0) + 60_000, aviso: 'Atualize o backup' },
  ])('avisa sobre origem remota inválida $data sem invalidar a projeção vigente', async (c) => {
    vi.spyOn(window.painel.consumer, 'monitoramento').mockResolvedValue({
      ok: true,
      valor: { ...ESTADO, backupRemotoEmMs: c.data },
    });
    render(<AvisoValidadeConsumer />);
    expect(await screen.findByRole('alert')).toHaveTextContent(c.aviso);
  });
  it('não avisa pelo nome do Drive quando a projeção vigente já confirmou a data do backup', async () => {
    const obter = vi.spyOn(window.painel.consumer, 'monitoramento').mockResolvedValue({
      ok: true,
      valor: { ...ESTADO, backupRemotoEmMs: null },
    });
    render(<AvisoValidadeConsumer />);
    await waitFor(() => {
      expect(obter).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});
