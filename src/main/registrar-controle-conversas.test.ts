import { beforeEach, expect, it, vi } from 'vitest';
import type { ControleConversasAtendimento } from '@contracts/controle-conversas-atendimento';
import {
  ATENDIMENTO_CONVERSAS_SUSPENSAS,
  ATENDIMENTO_RETOMAR_BOT,
  ATENDIMENTO_ASSUMIR,
} from '@contracts/controle-conversas-atendimento';
import { registrarControleConversas } from './registrar-controle-conversas';

const cenario = vi.hoisted(() => ({
  handlers: new Map<string, (evento: unknown, entrada?: unknown) => unknown>(),
  avisar: vi.fn(),
}));
vi.mock('electron', () => ({
  ipcMain: {
    handle: (canal: string, handler: (evento: unknown, entrada?: unknown) => unknown) =>
      cenario.handlers.set(canal, handler),
  },
}));
vi.mock('pino', () => ({ default: () => ({ warn: cenario.avisar }) }));
const controle = {
  listarConversasSuspensas: vi.fn().mockResolvedValue([]),
  retomarConversa: vi.fn().mockResolvedValue({ retomadaEmMs: 3000 }),
  assumirConversa: vi.fn().mockResolvedValue({ assumidaEmMs: 3000 }),
} satisfies ControleConversasAtendimento;
const contexto = { lojaAtiva: vi.fn().mockResolvedValue('loja-local'), validarAtivo: vi.fn() };
const entrada = { contatoId: '5511999999999', ultimaInteracaoEmMs: 1000, confirmado: true };
beforeEach(() => {
  vi.clearAllMocks();
  controle.listarConversasSuspensas.mockResolvedValue([]);
  controle.retomarConversa.mockResolvedValue({ retomadaEmMs: 3000 });
  controle.assumirConversa.mockResolvedValue({ assumidaEmMs: 3000 });
  contexto.lojaAtiva.mockResolvedValue('loja-local');
  contexto.validarAtivo.mockReset();
  cenario.handlers.clear();
  registrarControleConversas(controle, contexto);
});
it('resolve a loja no main para listar e retomar só a conversa confirmada', async () => {
  expect(await cenario.handlers.get(ATENDIMENTO_CONVERSAS_SUSPENSAS)?.(null)).toEqual({
    ok: true,
    valor: [],
  });
  expect(await cenario.handlers.get(ATENDIMENTO_RETOMAR_BOT)?.(null, entrada)).toEqual({
    ok: true,
    valor: { retomadaEmMs: 3000 },
  });
  expect(controle.listarConversasSuspensas).toHaveBeenCalledWith('loja-local');
  expect(controle.retomarConversa).toHaveBeenCalledWith('loja-local', entrada);
});
it.each([
  { ...entrada, lojaId: 'outra-loja' },
  { ...entrada, confirmado: false },
])('recusa entrada inválida sem alterar a conversa %#', async (valor) => {
  expect(await cenario.handlers.get(ATENDIMENTO_RETOMAR_BOT)?.(null, valor)).toMatchObject({
    ok: false,
  });
  expect(controle.retomarConversa).not.toHaveBeenCalled();
});
it('recusa aplicação encerrada antes e depois de resolver a loja', async () => {
  contexto.validarAtivo.mockImplementationOnce(() => {
    throw new Error('encerrada');
  });
  expect(await cenario.handlers.get(ATENDIMENTO_CONVERSAS_SUSPENSAS)?.(null)).toMatchObject({
    ok: false,
  });
  contexto.validarAtivo
    .mockImplementationOnce(() => undefined)
    .mockImplementationOnce(() => {
      throw new Error('encerrada');
    });
  expect(await cenario.handlers.get(ATENDIMENTO_RETOMAR_BOT)?.(null, entrada)).toMatchObject({
    ok: false,
  });
  expect(controle.listarConversasSuspensas).not.toHaveBeenCalled();
  expect(controle.retomarConversa).not.toHaveBeenCalled();
});
it('sanitiza erro e log sem expor telefone ou detalhes internos', async () => {
  vi.mocked(controle.retomarConversa).mockRejectedValueOnce(new Error('SEGREDO-SINTETICO'));
  const resultado = await cenario.handlers.get(ATENDIMENTO_RETOMAR_BOT)?.(null, entrada);
  expect(resultado).toMatchObject({
    ok: false,
    erro: { codigo: 'CONTROLE_CONVERSA_INDISPONIVEL' },
  });
  expect(JSON.stringify([resultado, cenario.avisar.mock.calls])).not.toContain('SEGREDO-SINTETICO');
  expect(JSON.stringify(cenario.avisar.mock.calls)).not.toContain(entrada.contatoId);
});
it('assumir usa loja do main e valida confirmação individual antes da escrita', async () => {
  expect(
    await cenario.handlers.get(ATENDIMENTO_ASSUMIR)?.(null, { ...entrada, confirmado: false }),
  ).toMatchObject({ ok: false });
  expect(controle.assumirConversa).not.toHaveBeenCalled();
  expect(await cenario.handlers.get(ATENDIMENTO_ASSUMIR)?.(null, entrada)).toEqual({
    ok: true,
    valor: { assumidaEmMs: 3000 },
  });
  expect(controle.assumirConversa).toHaveBeenCalledExactlyOnceWith('loja-local', entrada);
});
