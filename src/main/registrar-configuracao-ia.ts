import { join } from 'node:path';
import { ipcMain } from 'electron';
import {
  IA_REMOVER_CREDENCIAL_CHANNEL,
  IA_SALVAR_CREDENCIAL_CHANNEL,
  IA_STATUS_CHANNEL,
  validarEntradaCredencialIa,
  validarProvedorIa,
} from '@contracts/configuracao-ia';
import type { EstadoConfiguracaoIa } from '@contracts/configuracao-ia';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { CofreCredenciaisIa, FalhaCofreCredenciaisIa } from '@infrastructure/configuracao';

export function registrarConfiguracaoIa(diretorioUsuario: string): void {
  const cofre = new CofreCredenciaisIa(
    join(diretorioUsuario, 'segredos', 'credenciais-ia.v1.json'),
  );

  ipcMain.handle(IA_STATUS_CHANNEL, () => executar(() => cofre.consultarEstado()));
  ipcMain.handle(IA_SALVAR_CREDENCIAL_CHANNEL, (_evento, valor: unknown) =>
    executar(() => {
      const entrada = validarEntradaCredencialIa(valor);
      return cofre.salvar(entrada.provedor, entrada.chave);
    }),
  );
  ipcMain.handle(IA_REMOVER_CREDENCIAL_CHANNEL, (_evento, valor: unknown) =>
    executar(() => cofre.remover(validarProvedorIa(valor))),
  );
}

async function executar(
  operacao: () => Promise<EstadoConfiguracaoIa>,
): Promise<ResultadoOperacao<EstadoConfiguracaoIa>> {
  try {
    return { ok: true, valor: await operacao() };
  } catch (erro) {
    if (erro instanceof FalhaCofreCredenciaisIa) {
      return { ok: false, erro: { codigo: erro.codigo, mensagem: erro.message } };
    }
    return {
      ok: false,
      erro: {
        codigo: 'FALHA_CONFIGURACAO_IA',
        mensagem: 'Não foi possível consultar ou atualizar a configuração de IA.',
      },
    };
  }
}
