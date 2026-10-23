import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ipcMain } from 'electron';
import {
  IA_PEDIDO_OBTER,
  IA_PEDIDO_SALVAR,
  IA_PEDIDO_TESTAR,
  validarConfiguracaoIaPedido,
  type ConfiguracaoIaPedidos,
} from '@contracts/ia-pedido';
import { CofreCredenciaisIa } from '@infrastructure/configuracao';
import { ProvedorPedidoHttp } from '@infrastructure/ia/provedor-pedido-http';
import { CatalogoModelosGemini } from '@infrastructure/ia/catalogo-modelos-gemini';
import { FalhaConsultaIa, classificarFalhaIa } from '@infrastructure/ia/falhas-consulta-ia';
import { IA_MODELOS_GEMINI_LISTAR } from '@contracts/modelos-ia';
import type { ContextoInterpretacaoPedido } from '@contracts/ia-pedido';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import pino from 'pino';
const log = pino({ name: 'configuracao-ia-pedidos' });

type Contexto = Readonly<{
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  diretorioUsuario: string;
}>;
export function registrarIaPedidos(persistencia: ConfiguracaoIaPedidos, contexto: Contexto): void {
  const cofre = new CofreCredenciaisIa(
    join(contexto.diretorioUsuario, 'segredos', 'credenciais-ia.v1.json'),
  );
  const provedor = new ProvedorPedidoHttp(cofre);
  const catalogo = new CatalogoModelosGemini(cofre);
  let listando = false;
  ipcMain.handle(IA_MODELOS_GEMINI_LISTAR, (_e, valor: unknown) =>
    executar(contexto, async () => {
      if (valor !== undefined || listando) throw new FalhaConsultaIa('CATALOGO_INVALIDO');
      listando = true;
      try {
        return await catalogo.listar();
      } finally {
        listando = false;
      }
    }),
  );
  ipcMain.handle(IA_PEDIDO_OBTER, () =>
    executar(contexto, (loja) => persistencia.obterConfiguracaoIaPedido(loja)),
  );
  ipcMain.handle(IA_PEDIDO_SALVAR, (_e, valor: unknown) =>
    executar(contexto, async (loja) => {
      const config = validarConfiguracaoIaPedido(valor);
      await persistencia.salvarConfiguracaoIaPedido(loja, config);
      return config;
    }),
  );
  let testando = false;
  ipcMain.handle(IA_PEDIDO_TESTAR, () =>
    executar(contexto, async (loja) => {
      if (testando) throw new Error('Teste em andamento.');
      testando = true;
      try {
        const config = await persistencia.obterConfiguracaoIaPedido(loja);
        if (!config.modelo) throw new FalhaConsultaIa('MODELO_INVALIDO');
        if (!(await persistencia.reservarTesteIaPedido(loja, randomUUID())))
          throw new FalhaConsultaIa('LIMITE_LOCAL');
        return await provedor.testar(config, contextoTeste());
      } finally {
        testando = false;
      }
    }),
  );
}
async function executar<T>(
  contexto: Contexto,
  operacao: (loja: string) => Promise<T>,
): Promise<ResultadoOperacao<T>> {
  try {
    contexto.validarAtivo();
    const loja = await contexto.lojaAtiva();
    contexto.validarAtivo();
    return { ok: true, valor: await operacao(loja) };
  } catch (erro) {
    if (erro instanceof FalhaConsultaIa) {
      const diagnostico = classificarFalhaIa(erro);
      log.warn({ codigo: diagnostico.codigo }, 'Operação IA recusada.');
      return { ok: false, erro: diagnostico };
    }
    log.warn({ codigo: 'IA_PEDIDO_INDISPONIVEL' }, 'Operação de IA não confirmada.');
    return {
      ok: false,
      erro: {
        codigo: 'IA_PEDIDO_INDISPONIVEL',
        mensagem:
          'Não foi possível concluir a operação de IA. Confira a chave, o modelo e os limites.',
      },
    };
  }
}
function contextoTeste(): ContextoInterpretacaoPedido {
  return {
    contextoLoja: '',
    regrasDia: '',
    mensagem: 'Quero duas quentinhas de Prato Sintético com feijão separado',
    etapa: 'prato',
    itemAtual: null,
    pratos: [
      {
        numero: 1,
        nome: 'Prato Sintético',
        acompanhamentos: ['Arroz', 'Feijão'],
        incluiGuarnicao: false,
        opcoesGuarnicao: [],
        opcoesSalada: ['Verde'],
      },
    ],
  };
}
