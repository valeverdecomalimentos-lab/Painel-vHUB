import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { ZodError } from 'zod';
import {
  validarConsultaEventosParceiroConsumer,
  type ConsultaEventosParceiroConsumer,
} from '@contracts/eventos-parceiro-consumer';
import {
  validarDetalhePedidoParceiroConsumer,
  type DetalhePedidoParceiroConsumer,
} from '@contracts/detalhe-pedido-parceiro-consumer';
import {
  validarRetornoDetalheParceiroConsumer,
  type RetornoDetalheParceiroConsumer,
} from '@contracts/retorno-detalhe-parceiro-consumer';
import {
  validarAlteracaoStatusPedidoParceiroConsumer,
  type AlteracaoStatusPedidoParceiroConsumer,
} from '@contracts/status-pedido-parceiro-consumer';

const LIMITE_CORPO = 64 * 1024;
const LIMITE_CONCORRENCIA = 25;

export type OperacoesHttpParceiroConsumer = Readonly<{
  autenticar: (chave: string) => Promise<string | null>;
  consultarEventos: (lojaId: string) => Promise<ConsultaEventosParceiroConsumer>;
  obterPedido: (lojaId: string, pedidoId: string) => Promise<DetalhePedidoParceiroConsumer | null>;
  alterarStatus: (
    lojaId: string,
    status: AlteracaoStatusPedidoParceiroConsumer,
  ) => Promise<'aceito' | 'desconhecido' | 'conflito'>;
  receberDetalhe: (
    lojaId: string,
    detalhe: RetornoDetalheParceiroConsumer,
  ) => Promise<'aceito' | 'desconhecido' | 'conflito'>;
}>;

export type RotaParceiroConsumerHttp = 'polling' | 'detalhe' | 'status' | 'retornoDetalhe';

export function criarServidorHttpParceiroConsumer(
  operacoes: OperacoesHttpParceiroConsumer,
  observarChamada?: (rota: RotaParceiroConsumerHttp) => void,
) {
  let ativas = 0;
  const servidor = createServer((req, res) => {
    if (ativas >= LIMITE_CONCORRENCIA) {
      responder(res, 503, 5, 'Capacidade temporariamente indisponível.');
      return;
    }
    ativas += 1;
    void atender(req, res, operacoes, observarChamada)
      .catch((erro: unknown) => {
        if (res.headersSent) res.end();
        else if (
          erro instanceof ErroEntradaHttp ||
          erro instanceof ZodError ||
          erro instanceof SyntaxError
        )
          responder(res, 400, 2, 'Requisição inválida.');
        else responder(res, 503, 5, 'Operação temporariamente indisponível.');
      })
      .finally(() => {
        ativas -= 1;
      });
  });
  servidor.requestTimeout = 5_000;
  servidor.headersTimeout = 5_000;
  servidor.maxRequestsPerSocket = 100;
  return servidor;
}

async function atender(
  req: IncomingMessage,
  res: ServerResponse,
  operacoes: OperacoesHttpParceiroConsumer,
  observarChamada?: (rota: RotaParceiroConsumerHttp) => void,
): Promise<void> {
  const cabecalho = req.headers['xapikey'];
  const chave = typeof cabecalho === 'string' ? cabecalho : '';
  if (!chave || chave.length > 256) {
    responder(res, 401, 1, 'Credencial inválida.');
    return;
  }
  const lojaId = await operacoes.autenticar(chave);
  if (!lojaId) {
    responder(res, 401, 1, 'Credencial inválida.');
    return;
  }
  await encaminhar(req, res, operacoes, { lojaId, observarChamada });
}

async function encaminhar(
  req: IncomingMessage,
  res: ServerResponse,
  operacoes: OperacoesHttpParceiroConsumer,
  contexto: Readonly<{
    lojaId: string;
    observarChamada: ((rota: RotaParceiroConsumerHttp) => void) | undefined;
  }>,
): Promise<void> {
  const caminho = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (req.method === 'GET' && caminho === '/api/Polling') {
    registrarChamada(contexto.observarChamada, 'polling');
    const eventos = validarConsultaEventosParceiroConsumer(
      await operacoes.consultarEventos(contexto.lojaId),
    );
    if (eventos.items.length > 100) responder(res, 503, 5, 'Página indisponível.');
    else json(res, 200, eventos);
    return;
  }
  const pedidoId = /^\/api\/Order\/([0-9a-fA-F-]{36})$/u.exec(caminho)?.[1];
  if (req.method === 'GET' && pedidoId) {
    registrarChamada(contexto.observarChamada, 'detalhe');
    const detalhe = await operacoes.obterPedido(contexto.lojaId, pedidoId);
    if (detalhe) json(res, 200, validarDetalhePedidoParceiroConsumer(detalhe));
    else responder(res, 404, 4, 'Pedido desconhecido.');
    return;
  }
  if (req.method === 'POST') {
    observarPost(caminho, contexto.observarChamada);
    await encaminharPost(req, res, operacoes, { lojaId: contexto.lojaId, caminho });
    return;
  }
  responder(res, 404, 4, 'Rota desconhecida.');
}

function observarPost(
  caminho: string,
  observarChamada?: (rota: RotaParceiroConsumerHttp) => void,
): void {
  if (caminho === '/api/Order') registrarChamada(observarChamada, 'status');
  if (caminho === '/api/InfoOrderDetail') registrarChamada(observarChamada, 'retornoDetalhe');
}

function registrarChamada(
  observarChamada: ((rota: RotaParceiroConsumerHttp) => void) | undefined,
  rota: RotaParceiroConsumerHttp,
): void {
  observarChamada?.(rota);
}

async function encaminharPost(
  req: IncomingMessage,
  res: ServerResponse,
  operacoes: OperacoesHttpParceiroConsumer,
  contexto: Readonly<{ lojaId: string; caminho: string }>,
): Promise<void> {
  if (contexto.caminho === '/api/Order') {
    const entrada = validarAlteracaoStatusPedidoParceiroConsumer(await lerCorpo(req));
    confirmar(res, await operacoes.alterarStatus(contexto.lojaId, entrada));
    return;
  }
  if (contexto.caminho === '/api/InfoOrderDetail') {
    const entrada = validarRetornoDetalheParceiroConsumer(await lerCorpo(req));
    confirmar(res, await operacoes.receberDetalhe(contexto.lojaId, entrada));
    return;
  }
  responder(res, 404, 4, 'Rota desconhecida.');
}

class ErroEntradaHttp extends Error {}

async function lerCorpo(req: IncomingMessage): Promise<unknown> {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json'))
    throw new ErroEntradaHttp();
  let tamanho = 0;
  const partes: Buffer[] = [];
  for await (const parte of req) {
    const bytes = Buffer.isBuffer(parte) ? parte : Buffer.from(parte as Uint8Array);
    tamanho += bytes.length;
    if (tamanho > LIMITE_CORPO) throw new ErroEntradaHttp();
    partes.push(bytes);
  }
  return JSON.parse(Buffer.concat(partes).toString('utf8')) as unknown;
}

function confirmar(res: ServerResponse, resultado: 'aceito' | 'desconhecido' | 'conflito'): void {
  if (resultado === 'aceito') {
    json(res, 200, { statusCode: 0, reasonPhrase: null });
    return;
  }
  if (resultado === 'desconhecido') {
    responder(res, 404, 4, 'Pedido desconhecido.');
    return;
  }
  responder(res, 409, 9, 'Transição não confirmada.');
}

function responder(res: ServerResponse, status: number, codigo: number, motivo: string): void {
  json(res, status, { statusCode: codigo, reasonPhrase: motivo });
}

function json(res: ServerResponse, status: number, valor: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(valor));
}
