import { ipcMain } from 'electron';
import pino from 'pino';
import {
  ATENDIMENTO_CONVERSAS_SUSPENSAS,
  ATENDIMENTO_RETOMAR_BOT,
  validarEntradaRetomadaBot,
  type ControleConversasAtendimento,
} from '@contracts/controle-conversas-atendimento';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';

const log = pino({ name: 'controle-conversas-atendimento' });
type ContextoControle = Readonly<{ lojaAtiva: () => Promise<string>; validarAtivo: () => void }>;

export function registrarControleConversas(
  controle: ControleConversasAtendimento,
  contexto: ContextoControle,
): void {
  ipcMain.handle(ATENDIMENTO_CONVERSAS_SUSPENSAS, () =>
    executar(contexto, (lojaId) => controle.listarConversasSuspensas(lojaId)),
  );
  ipcMain.handle(ATENDIMENTO_RETOMAR_BOT, (_evento, valor: unknown) =>
    executar(contexto, (lojaId) =>
      controle.retomarConversa(lojaId, validarEntradaRetomadaBot(valor)),
    ),
  );
}

async function executar<T>(
  contexto: ContextoControle,
  operacao: (lojaId: string) => Promise<T>,
): Promise<ResultadoOperacao<T>> {
  try {
    contexto.validarAtivo();
    const lojaId = await contexto.lojaAtiva();
    contexto.validarAtivo();
    return { ok: true, valor: await operacao(lojaId) };
  } catch {
    log.warn(
      { codigo: 'CONTROLE_CONVERSA_INDISPONIVEL' },
      'Operação de conversa recusada; confira a lista e a configuração.',
    );
    return {
      ok: false,
      erro: {
        codigo: 'CONTROLE_CONVERSA_INDISPONIVEL',
        mensagem: 'Não foi possível concluir. Confira o menu e atualize a lista antes de repetir.',
      },
    };
  }
}
