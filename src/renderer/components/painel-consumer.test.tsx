import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { BackupDrive } from '@contracts/operacoes-integracoes';
import { PainelConsumer } from './painel-consumer';

const BACKUP: BackupDrive = {
  origem: 'pasta',
  nomeArquivo: 'backup-teste.fbk',
  alteradoEm: null,
  tamanhoBytes: 1024,
  horarioBackup: null,
  urlArquivo: 'https://drive.google.com/file/d/arquivo-teste/view',
};

afterEach(() => {
  vi.restoreAllMocks();
});

function preencherFonte(): void {
  render(<PainelConsumer />);
  fireEvent.click(screen.getByText('Ferramentas técnicas de diagnóstico'));
  fireEvent.change(screen.getByLabelText('Link compartilhado do backup no Google Drive'), {
    target: { value: 'https://drive.google.com/drive/folders/pasta-teste' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Testar fonte real' }));
}

it('valida exatamente o arquivo apresentado pela consulta da pasta', async () => {
  vi.spyOn(window.painel.consumer, 'consultarDrive').mockResolvedValue({ ok: true, valor: BACKUP });
  const baixar = vi.spyOn(window.painel.consumer, 'validarDownload').mockResolvedValue({
    ok: true,
    valor: { tamanhoBytes: 1024, sha256: 'a'.repeat(64) },
  });
  preencherFonte();

  fireEvent.click(await screen.findByRole('button', { name: 'Validar download sem importar' }));

  expect(await screen.findByText(/Download validado/)).toBeVisible();
  expect(baixar).toHaveBeenCalledExactlyOnceWith(BACKUP.urlArquivo);
});

it('mostra o token do parceiro uma vez e informa que os pedidos ainda não estão ativos', async () => {
  const token = `${'a'.repeat(32)}.${'b'.repeat(64)}`;
  const emitir = vi.spyOn(window.painel.consumer, 'emitirTokenParceiro').mockResolvedValue({
    ok: true,
    valor: { token },
  });
  render(<PainelConsumer />);
  fireEvent.click(await screen.findByRole('button', { name: 'Gerar token desta loja' }));

  expect(await screen.findByDisplayValue(token)).toBeVisible();
  expect(emitir).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button', { name: 'Gerar token desta loja' })).not.toBeInTheDocument();
  expect(screen.getByText(/ainda não ativa o servidor nem envia pedidos/)).toBeVisible();
  expect(screen.getByText('CNPJ e Razão Social')).toBeVisible();
  expect(screen.getByText('Polling (GET)')).toBeVisible();
  expect(screen.getAllByText('URL indisponível até iniciar o serviço.')).toHaveLength(4);
});

it('prepara o snapshot persistente apenas para o arquivo confirmado', async () => {
  vi.spyOn(window.painel.consumer, 'consultarDrive').mockResolvedValue({ ok: true, valor: BACKUP });
  const sincronizar = vi.spyOn(window.painel.consumer, 'sincronizarDrive').mockResolvedValue({
    ok: true,
    valor: {
      armazenadoEm: '2026-10-01T12:00:00.000Z',
      nomeArquivo: 'backup-teste.fbk',
      sha256: 'b'.repeat(64),
      situacao: 'novo',
      tamanhoBytes: 1024,
    },
  });
  preencherFonte();

  fireEvent.click(await screen.findByRole('button', { name: 'Baixar snapshot real' }));

  expect(await screen.findByText(/Snapshot preparado/)).toBeVisible();
  expect(sincronizar).toHaveBeenCalledExactlyOnceWith(BACKUP.urlArquivo);
});

it('valida a restauração isolada somente após preparar o snapshot', async () => {
  vi.spyOn(window.painel.consumer, 'consultarDrive').mockResolvedValue({ ok: true, valor: BACKUP });
  vi.spyOn(window.painel.consumer, 'sincronizarDrive').mockResolvedValue({
    ok: true,
    valor: {
      armazenadoEm: '2026-10-03T12:00:00.000Z',
      nomeArquivo: 'backup-teste.fbk',
      sha256: 'c'.repeat(64),
      situacao: 'novo',
      tamanhoBytes: 1024,
    },
  });
  const restaurar = vi.spyOn(window.painel.consumer, 'validarRestauracao').mockResolvedValue({
    ok: true,
    valor: { formato: 'backup-firebird', restauradoEm: '2026-10-03T12:00:00.000Z' },
  });
  preencherFonte();
  expect(
    screen.queryByRole('button', { name: 'Validar restauração isolada' }),
  ).not.toBeInTheDocument();

  fireEvent.click(await screen.findByRole('button', { name: 'Baixar snapshot real' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Validar restauração isolada' }));

  expect(await screen.findByText(/Restauração isolada validada/)).toBeVisible();
  expect(restaurar).toHaveBeenCalledOnce();
});

it('valida a restauração somente após preparar o snapshot', async () => {
  vi.spyOn(window.painel.consumer, 'consultarDrive').mockResolvedValue({ ok: true, valor: BACKUP });
  vi.spyOn(window.painel.consumer, 'sincronizarDrive').mockResolvedValue({
    ok: true,
    valor: {
      armazenadoEm: '2026-10-03T12:00:00.000Z',
      nomeArquivo: 'backup-teste.fbk',
      sha256: 'c'.repeat(64),
      situacao: 'novo',
      tamanhoBytes: 1024,
    },
  });
  const restaurar = vi.spyOn(window.painel.consumer, 'validarRestauracao').mockResolvedValue({
    ok: true,
    valor: { formato: 'backup-firebird', restauradoEm: '2026-10-03T12:00:00.000Z' },
  });
  preencherFonte();
  fireEvent.click(await screen.findByRole('button', { name: 'Baixar snapshot real' }));

  fireEvent.click(await screen.findByRole('button', { name: 'Validar restauração isolada' }));

  expect(await screen.findByText(/Restauração isolada validada/)).toBeVisible();
  expect(restaurar).toHaveBeenCalledExactlyOnceWith();
});

it('invalida os metadados anteriores ao editar a fonte', async () => {
  vi.spyOn(window.painel.consumer, 'consultarDrive').mockResolvedValue({ ok: true, valor: BACKUP });
  preencherFonte();
  await screen.findByText(BACKUP.nomeArquivo ?? '');

  fireEvent.change(screen.getByLabelText('Link compartilhado do backup no Google Drive'), {
    target: { value: 'https://drive.google.com/drive/folders/outra-pasta' },
  });

  expect(screen.queryByText('backup-teste.fbk')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Validar download sem importar' }),
  ).not.toBeInTheDocument();
});

it('apresenta rejeição IPC da consulta e libera o formulário', async () => {
  vi.spyOn(window.painel.consumer, 'consultarDrive').mockRejectedValue(new Error('dados internos'));
  preencherFonte();

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível concluir a operação',
  );
  expect(screen.getByRole('button', { name: 'Testar fonte real' })).toBeEnabled();
  expect(screen.getByLabelText('Link compartilhado do backup no Google Drive')).toBeEnabled();
  expect(screen.queryByText('dados internos')).not.toBeInTheDocument();
});

it('não mantém diagnóstico em carregamento se a ponte falhar', async () => {
  vi.spyOn(window.painel.consumer, 'diagnosticar').mockRejectedValue(new Error('dados internos'));
  render(<PainelConsumer />);

  expect(
    await screen.findByText(/Não foi possível verificar as ferramentas Firebird/),
  ).toBeVisible();
  expect(screen.queryByText('Verificando gbak e isql...')).not.toBeInTheDocument();
});
