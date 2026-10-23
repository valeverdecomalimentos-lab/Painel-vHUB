import { ipcMain } from 'electron';
import pino from 'pino';
import {
  ATENDIMENTO_CONVERSAS_SUSPENSAS,
  ATENDIMENTO_RETOMAR_BOT,
  ATENDIMENTO_ASSUMIR,
  validarEntradaRetomadaBot,
  type ControleConversasAtendimento,
} from '@contracts/controle-conversas-atendimento';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import type { ConsultaIdentidadeContatos } from '@contracts/identidade-contato-atendimento';

const log = pino({ name: 'controle-conversas-atendimento' });
type ContextoControle = Readonly<{
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  identificarContatos?: ConsultaIdentidadeContatos;
}>;

export function registrarControleConversas(
  controle: ControleConversasAtendimento,
  contexto: ContextoControle,
): void {
  ipcMain.handle(ATENDIMENTO_CONVERSAS_SUSPENSAS, () =>
    executar(contexto, async (lojaId) => {
      const lista = await controle.listarConversasSuspensas(lojaId);
      if (!contexto.identificarContatos || !lista.length) return lista;
      const identidades = await contexto.identificarContatos(
        lojaId,
        lista.map((c) => c.contatoId),
      );
      return lista.map((c, i) => ({ ...c, identidade: identidades[i] }));
    }),
  );
  ipcMain.handle(ATENDIMENTO_RETOMAR_BOT, (_evento, valor: unknown) =>
    executar(contexto, (lojaId) =>
      controle.retomarConversa(lojaId, validarEntradaRetomadaBot(valor)),
    ),
  );
  ipcMain.handle(ATENDIMENTO_ASSUMIR, (_evento, valor: unknown) =>
    executar(contexto, (lojaId) =>
      controle.assumirConversa(lojaId, validarEntradaRetomadaBot(valor)),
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
