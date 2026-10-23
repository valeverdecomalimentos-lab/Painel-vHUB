import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { userInfo } from 'node:os';
import { ipcMain } from 'electron';
import pino from 'pino';
import {
  CAMPANHAS_CONSULTAR,
  CAMPANHA_PREPARAR,
  CAMPANHA_TESTAR,
  CAMPANHA_COMANDAR,
  validarPreparacaoCampanha,
  validarReferenciaCampanha,
  validarComandoCampanha,
} from '@contracts/campanhas';
import type { DependenciasCampanhas } from '@contracts/operacao-campanhas';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { GerenciarCampanhas } from '@application/campanhas/gerenciar-campanhas';
import { ExecutarFilaCampanhas } from '@application/campanhas/executar-fila-campanhas';
import { RepositorioCampanhasSqlite } from '@infrastructure/campanhas/repositorio-campanhas-sqlite';
import { FalhaWhatsappWeb, type AdapterWhatsappWeb } from '@infrastructure/whatsapp';
import type { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import type { IntegracoesConsumer } from './integracoes-consumer';
import { montarFonteCampanhas } from './fonte-campanhas';

type Contexto = Readonly<{
  diretorioUsuario: string;
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  consumer: IntegracoesConsumer;
  persistencia: PersistenciaAtendimentoSqlite;
  sessao: () => Readonly<{ lojaId: string | null; canal: AdapterWhatsappWeb | null }>;
}>;
const log = pino({ name: 'campanhas' });
export function registrarCampanhas(contexto: Contexto): () => Promise<void> {
  const repositorio = new RepositorioCampanhasSqlite(
    join(contexto.diretorioUsuario, 'campanhas.sqlite'),
  );
  const d = criarDependencias(contexto, repositorio);
  const gerencia = new GerenciarCampanhas(d);
  let operacao: Promise<unknown> = Promise.resolve();
  let encerrando = false;
  const executar = <T>(acao: (loja: string) => Promise<T>): Promise<ResultadoOperacao<T>> => {
    const atual = operacao.then(async () => {
      try {
        contexto.validarAtivo();
        if (encerrando) throw new Error('O aplicativo está encerrando.');
        return { ok: true as const, valor: await acao(await contexto.lojaAtiva()) };
      } catch (erro) {
        log.warn({ codigo: 'OPERACAO_CAMPANHA_RECUSADA' }, 'Operação de campanha não concluída.');
        return {
          ok: false as const,
          erro: { codigo: 'CAMPANHA_RECUSADA', mensagem: mensagemErro(erro) },
        };
      }
    });
    operacao = atual;
    return atual;
  };
  ipcMain.handle(CAMPANHAS_CONSULTAR, () => executar((loja) => gerencia.consultar(loja)));
  ipcMain.handle(CAMPANHA_PREPARAR, (_evento, valor: unknown) =>
    executar((loja) => gerencia.preparar(loja, validarPreparacaoCampanha(valor))),
  );
  ipcMain.handle(CAMPANHA_TESTAR, (_evento, valor: unknown) =>
    executar((loja) => gerencia.testar(loja, validarReferenciaCampanha(valor))),
  );
  ipcMain.handle(CAMPANHA_COMANDAR, (_evento, valor: unknown) =>
    executar((loja) => gerencia.comandar(loja, validarComandoCampanha(valor), userInfo().username)),
  );
  const parar = iniciarProcessamento(d, contexto.lojaAtiva);
  return async () => {
    encerrando = true;
    await parar();
    await operacao;
    repositorio.fechar();
  };
}
function criarDependencias(
  contexto: Contexto,
  repositorio: RepositorioCampanhasSqlite,
): DependenciasCampanhas {
  const sessao = (loja: string) => {
    const atual = contexto.sessao();
    return atual.lojaId === loja && atual.canal?.consultarStatus().estado === 'pronto'
      ? atual.canal
      : null;
  };
  return {
    repositorio,
    operador: () => userInfo().username,
    agora: Date.now,
    gerarId: randomUUID,
    hash: (texto) => createHash('sha256').update(texto).digest('hex'),
    codigoErro: (erro) =>
      erro instanceof FalhaWhatsappWeb ? erro.codigo : 'RESULTADO_INDETERMINADO',
    sessao: (loja) => sessao(loja)?.obterIdentificadorSessao() ?? null,
    bloqueioTelefone: async (loja, telefone) => {
      const bloqueios = await contexto.persistencia.bloqueiosCampanhas(loja);
      return bloqueios.get('*') ?? bloqueios.get(telefone) ?? null;
    },
    fonte: async (loja) => {
      const [dados, bloqueios, perfil] = await Promise.all([
        contexto.consumer.fonteCampanhas(loja),
        contexto.persistencia.bloqueiosCampanhas(loja),
        contexto.persistencia.obterPerfilLoja(loja),
      ]);
      return montarFonteCampanhas({ ...dados, bloqueios, nomeLoja: perfil.nomeLoja });
    },
    enviar: async (saida, verificar) => {
      contexto.validarAtivo();
      if (saida.lojaId !== (await contexto.lojaAtiva()))
        throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'A loja ativa mudou.');
      const canal = sessao(saida.lojaId);
      if (!canal) throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'Conecte o WhatsApp.');
      return canal.enviarMensagemCampanha(
        saida,
        async () => saida.lojaId === (await contexto.lojaAtiva()) && verificar(),
      );
    },
  };
}
function iniciarProcessamento(d: DependenciasCampanhas, lojaAtiva: () => Promise<string>) {
  const executor = new ExecutarFilaCampanhas(d);
  let atual: Promise<void> = Promise.resolve();
  let ocupado = false;
  const temporizador = setInterval(() => {
    if (ocupado) return;
    ocupado = true;
    atual = lojaAtiva()
      .then((loja) => executor.processar(loja))
      .catch(() => {
        clearInterval(temporizador);
        log.error(
          { codigo: 'FILA_CAMPANHAS_INTERROMPIDA' },
          'Fila interrompida por falha de persistência ou leitura. Reabra o aplicativo para revisar a recuperação.',
        );
      })
      .finally(() => {
        ocupado = false;
      });
  }, 100);
  temporizador.unref();
  return async () => {
    clearInterval(temporizador);
    await atual;
  };
}
function mensagemErro(erro: unknown): string {
  if (erro instanceof Error && erro.name === 'Error') return erro.message;
  return 'Não foi possível concluir. Confira os campos, a fonte Consumer e a conexão WhatsApp.';
}
