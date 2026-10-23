import { join } from 'node:path';
import pino from 'pino';
import type { PersistenciaAtendimento } from '@contracts/index';
import type { ConfiguracaoIaPedidos } from '@contracts/ia-pedido';
import { CofreCredenciaisIa } from '@infrastructure/configuracao';
import { ProvedorPedidoHttp } from '@infrastructure/ia/provedor-pedido-http';
import { criarAssistentePedidoIa } from '@application/atendimento/interpretar-pedido-ia';
import { criarTradutorListaHortifruti } from '@application/atendimento/traduzir-lista-hortifruti';
import type { ConsultaCatalogoAtendimento } from '@contracts/catalogo-atendimento';
const log = pino({ name: 'ia-pedido' });
function criarAssistentePedidosOperacional(
  persistencia: PersistenciaAtendimento & ConfiguracaoIaPedidos,
  diretorio: string,
) {
  return criarAssistentePedidoIa(persistencia, criarProvedorIaAtendimento(diretorio), (codigo) => {
    log.info({ codigo }, 'Resultado sanitizado de interpretação de pedido.');
  });
}
function criarProvedorIaAtendimento(diretorio: string): ProvedorPedidoHttp {
  return new ProvedorPedidoHttp(
    new CofreCredenciaisIa(join(diretorio, 'segredos', 'credenciais-ia.v1.json')),
  );
}
function criarTradutorHortifrutiOperacional(
  persistencia: PersistenciaAtendimento & ConfiguracaoIaPedidos,
  diretorio: string,
  consultarCatalogo: ConsultaCatalogoAtendimento,
) {
  return criarTradutorListaHortifruti(persistencia, criarProvedorIaAtendimento(diretorio), {
    consultarCatalogo,
    registrar: (codigo) => {
      log.info({ codigo }, 'Organização de hortifruti indisponível; manter original.');
    },
  });
}
export function criarFerramentasIaOperacionais(
  persistencia: PersistenciaAtendimento & ConfiguracaoIaPedidos,
  diretorio: string,
  consultarCatalogo: ConsultaCatalogoAtendimento,
) {
  return {
    consultarCatalogo,
    assistentePedido: criarAssistentePedidosOperacional(persistencia, diretorio),
    tradutorHortifruti: criarTradutorHortifrutiOperacional(
      persistencia,
      diretorio,
      consultarCatalogo,
    ),
    assistenteContinuidade: criarProvedorIaAtendimento(diretorio),
  };
}
