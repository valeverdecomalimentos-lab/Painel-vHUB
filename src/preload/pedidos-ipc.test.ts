import { describe, expect, it, vi } from 'vitest';
import type { PainelApi } from '@contracts/painel-api';
import { IA_PEDIDO_TESTAR } from '@contracts/ia-pedido';
import { IA_MODELOS_GEMINI_LISTAR } from '@contracts/modelos-ia';
import { PEDIDOS_LISTAR, PEDIDO_REVISAR } from '@contracts/pedidos-atendimento';
import { PEDIDO_HISTORICO } from '@contracts/gestao-pedidos-atendimento';
import { PEDIDO_PREVIA, validarPreviaPedido } from '@contracts/previa-pedido';
import { ATENDIMENTO_ASSUMIR } from '@contracts/controle-conversas-atendimento';
import { IMPRESSORAS_LISTAR } from '@contracts/perfil-loja';
const cenario = vi.hoisted(() => ({ api: undefined as PainelApi | undefined, invocar: vi.fn() }));
vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (_nome: string, api: PainelApi) => {
      cenario.api = api;
    },
  },
  ipcRenderer: { invoke: cenario.invocar, on: vi.fn(), removeListener: vi.fn() },
}));
import './index';
it('lista impressoras sem payload e bloqueia campos brutos de driver na ponte', async () => {
  cenario.invocar.mockClear();
  cenario.invocar.mockResolvedValueOnce({
    ok: true,
    valor: [{ nome: 'FILA', nomeExibido: 'Cozinha' }],
  });
  expect(await cenario.api?.loja.impressoras()).toMatchObject({ ok: true });
  expect(cenario.invocar).toHaveBeenLastCalledWith(IMPRESSORAS_LISTAR);
  cenario.invocar.mockResolvedValueOnce({
    ok: true,
    valor: [{ nome: 'FILA', nomeExibido: 'Cozinha', options: { segredo: 'privado' } }],
  });
  await expect(cenario.api?.loja.impressoras()).rejects.toThrow();
});
describe('Preload da IA de pedidos', () => {
  it('consulta catálogo sem payload e rejeita modelo ou resposta que exponha segredo', async () => {
    cenario.invocar.mockResolvedValueOnce({
      ok: true,
      valor: [{ id: 'gemini-sintetico', nome: 'Modelo' }],
    });
    expect(await cenario.api?.configuracaoIa.modelosGemini()).toMatchObject({ ok: true });
    expect(cenario.invocar).toHaveBeenCalledWith(IA_MODELOS_GEMINI_LISTAR);
    cenario.invocar.mockResolvedValueOnce({
      ok: true,
      valor: [{ id: 'AQ.chave-sintetica', nome: 'Chave' }],
    });
    await expect(cenario.api?.configuracaoIa.modelosGemini()).rejects.toThrow('inválido');
  });
  it('valida retorno booleano do teste sintético', async () => {
    cenario.invocar.mockResolvedValueOnce({ ok: true, valor: { disponivel: true } });
    expect(await cenario.api?.configuracaoIa.testarPedido()).toEqual({
      ok: true,
      valor: { disponivel: true },
    });
    expect(cenario.invocar).toHaveBeenCalledWith(IA_PEDIDO_TESTAR);
  });
  it('rejeita resposta malformada no limite IPC', async () => {
    cenario.invocar.mockResolvedValueOnce({ ok: true, valor: { disponivel: 'sim' } });
    await expect(cenario.api?.configuracaoIa.testarPedido()).rejects.toThrow('inválida');
  });
});
it('prévia exige referência exata e HTML limitado sem scripts na ponte', async () => {
  const html = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"></head><body>Comanda</body></html>`;
  cenario.invocar.mockResolvedValueOnce({ ok: true, valor: { html, formato: '80mm' } });
  expect(await cenario.api?.pedidos.previa({ id: 'p', revisao: 1 })).toMatchObject({
    ok: true,
    valor: { html },
  });
  expect(cenario.invocar).toHaveBeenLastCalledWith(PEDIDO_PREVIA, { id: 'p', revisao: 1 });
  for (const valor of [
    { html: '<script>x</script>', formato: '80mm' },
    { html, formato: '80mm', chave: 'extra' },
    { html: html.replace('</body>', '<script>x</script></body>'), formato: '80mm' },
    { html: html.replace("script-src 'none'", "script-src 'unsafe-inline'"), formato: '80mm' },
  ])
    expect(() => validarPreviaPedido(valor)).toThrow();
});
it('ponte de pedidos preserva chamada antiga, valida filtro e histórico antes de liberar dados', async () => {
  cenario.invocar.mockResolvedValueOnce({ ok: true, valor: [] });
  expect(await cenario.api?.pedidos.listar()).toEqual({ ok: true, valor: [] });
  expect(cenario.invocar).toHaveBeenLastCalledWith(PEDIDOS_LISTAR);
  cenario.invocar.mockResolvedValueOnce({ ok: true, valor: [] });
  await cenario.api?.pedidos.listar({ grupo: 'concluidos' });
  expect(cenario.invocar).toHaveBeenLastCalledWith(PEDIDOS_LISTAR, { grupo: 'concluidos' });
  cenario.invocar.mockResolvedValueOnce({ ok: true, valor: [{ acao: 'inválida' }] });
  await expect(cenario.api?.pedidos.historico({ id: 'p', revisao: 1 })).rejects.toThrow();
  expect(cenario.invocar).toHaveBeenLastCalledWith(PEDIDO_HISTORICO, { id: 'p', revisao: 1 });
});

it('ponte leva conclusão e retomada juntas e recusa no canal de impressão antes de IPC', async () => {
  const entrada = {
    id: 'p',
    revisao: 0,
    acao: 'concluir' as const,
    retomadaBot: { contatoId: '123456789@lid', ultimaInteracaoEmMs: 10, confirmado: true as const },
  };
  cenario.invocar.mockResolvedValueOnce({
    ok: false,
    erro: { codigo: 'SINTETICO', mensagem: 'Operação sintética não confirmada.' },
  });
  await cenario.api?.pedidos.revisar(entrada);
  expect(cenario.invocar).toHaveBeenLastCalledWith(PEDIDO_REVISAR, entrada);
  const chamadas = cenario.invocar.mock.calls.length;
  await expect(cenario.api?.pedidos.imprimir(entrada as never)).rejects.toThrow();
  await expect(cenario.api?.pedidos.revisar({ ...entrada, acao: 'aprovar' })).rejects.toThrow();
  expect(cenario.invocar.mock.calls).toHaveLength(chamadas);
});
it('ponte aceita impressão manual de rascunho ou pedido aprovado', async () => {
  cenario.invocar.mockResolvedValueOnce({ ok: true, valor: { estado: 'cancelada' } });
  await cenario.api?.pedidos.imprimir({ id: 'p', revisao: 1, acao: 'rascunho' });
  expect(cenario.invocar).toHaveBeenLastCalledWith('atendimento:pedido:imprimir', {
    id: 'p',
    revisao: 1,
    acao: 'rascunho',
  });
});
it('assumir valida entrada e comprovante na ponte real sem expor dados extras', async () => {
  const entrada = {
    contatoId: '123456789@lid',
    ultimaInteracaoEmMs: 10,
    confirmado: true as const,
  };
  cenario.invocar.mockClear();
  await expect(
    cenario.api?.atendimento.assumirAtendimento({ ...entrada, confirmado: false } as never),
  ).rejects.toThrow();
  expect(cenario.invocar).not.toHaveBeenCalled();
  cenario.invocar.mockResolvedValueOnce({ ok: true, valor: { assumidaEmMs: 20 } });
  expect(await cenario.api?.atendimento.assumirAtendimento(entrada)).toEqual({
    ok: true,
    valor: { assumidaEmMs: 20 },
  });
  expect(cenario.invocar).toHaveBeenLastCalledWith(ATENDIMENTO_ASSUMIR, entrada);
  cenario.invocar.mockResolvedValueOnce({
    ok: true,
    valor: { assumidaEmMs: 20, extra: 'segredo' },
  });
  await expect(cenario.api?.atendimento.assumirAtendimento(entrada)).rejects.toThrow();
});
