import type { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarImpressorAutomaticoPedidos } from './impressao-automatica-pedidos';
import { registrarControleConversas } from './registrar-controle-conversas';
import { registrarPerfilLoja } from './registrar-perfil-loja';
import { registrarImpressaoCardapio } from './registrar-impressao-cardapio';
import { registrarPedidosAtendimento } from './registrar-pedidos-atendimento';
import { registrarIaPedidos } from './registrar-ia-pedidos';

export function registrarDadosAtendimento(
  persistencia: PersistenciaAtendimentoSqlite,
  contexto: Parameters<typeof registrarPedidosAtendimento>[1],
) {
  registrarIaPedidos(persistencia, contexto);
  registrarPedidosAtendimento(persistencia, contexto);
  registrarPerfilLoja(persistencia, contexto);
  registrarImpressaoCardapio(persistencia, contexto);
  registrarControleConversas(persistencia, contexto);
  return criarImpressorAutomaticoPedidos(persistencia, contexto);
}
