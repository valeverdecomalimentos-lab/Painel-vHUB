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
  expect(screen.getByText(/O envio ao Consumer exige conferência manual/)).toBeVisible();
  expect(screen.getByText('CNPJ e Razão Social')).toBeVisible();
  expect(screen.getByText('Quatro URLs GET/POST')).toBeVisible();
  expect(screen.getByText('As URLs aparecem após iniciar a API local.')).toBeVisible();
});

it('importa o cardápio exportado e mostra a origem dos preços e códigos', async () => {
  const importar = vi.spyOn(window.painel.consumer, 'importarCatalogo').mockResolvedValue({
    ok: true,
    valor: {
      quantidadeProdutos: 516,
      importadoEm: '2026-12-12T12:35:00.000Z',
      sha256: 'a'.repeat(64),
    },
  });
  render(<PainelConsumer />);
  fireEvent.click(screen.getByRole('button', { name: 'Importar planilha .xlsx do Consumer' }));
  expect(importar).toHaveBeenCalledOnce();
  expect(await screen.findByText(/516 produtos · importado em/)).toBeVisible();
  expect(screen.getByText(/Preços e códigos vêm da planilha exportada/)).toBeVisible();
});

it('apresenta as quatro URLs locais somente depois de iniciar o serviço', async () => {
  vi.spyOn(window.painel.consumer, 'estadoParceiro').mockResolvedValue({
    ok: true,
    valor: { configurada: true, revogada: false },
  });
  const urls = {
    polling: 'http://127.0.0.1:18167/api/Polling',
    detalhe: 'http://127.0.0.1:18167/api/Order',
    status: 'http://127.0.0.1:18167/api/Order',
    retornoDetalhe: 'http://127.0.0.1:18167/api/InfoOrderDetail',
  };
  vi.spyOn(window.painel.consumer, 'iniciarServicoParceiro').mockResolvedValue({
    ok: true,
    valor: {
      ativo: true,
      urls,
      chamadas: { polling: 0, detalhe: 0, status: 0, retornoDetalhe: 0 },
    },
  });
  render(<PainelConsumer />);
  fireEvent.click(await screen.findByRole('button', { name: 'Iniciar API local' }));
  expect(await screen.findByDisplayValue(urls.polling)).toBeVisible();
  expect(screen.getAllByDisplayValue(urls.detalhe)).toHaveLength(2);
  expect(screen.getByDisplayValue(urls.retornoDetalhe)).toBeVisible();
  expect(
    screen.getByText(/Pedidos conferidos podem ser disponibilizados manualmente/),
  ).toBeVisible();
});

it('atualiza o horário da chamada autenticada após a validação no Consumer', async () => {
  const consultar = vi.spyOn(window.painel.consumer, 'servicoParceiro');
  consultar.mockResolvedValueOnce({ ok: true, valor: { ativo: false, urls: null } });
  consultar.mockResolvedValueOnce({
    ok: true,
    valor: {
      ativo: true,
      ultimaConsultaEm: '2026-12-11T12:00:00.000Z',
      chamadas: { polling: 3, detalhe: 1, status: 0, retornoDetalhe: 0 },
      urls: {
        polling: 'http://127.0.0.1:18167/api/Polling',
        detalhe: 'http://127.0.0.1:18167/api/Order',
        status: 'http://127.0.0.1:18167/api/Order',
        retornoDetalhe: 'http://127.0.0.1:18167/api/InfoOrderDetail',
      },
    },
  });
  render(<PainelConsumer />);
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar diagnóstico' }));
  expect(await screen.findByText(/Última chamada autenticada:/)).toBeVisible();
  expect(screen.getByText('Chamadas autenticadas por rota nesta sessão:')).toBeVisible();
  expect(screen.getByText('Polling (GET)')).toBeVisible();
  expect(screen.getByText(/Não comprovam que o Consumer aceitou um pedido/)).toBeVisible();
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
