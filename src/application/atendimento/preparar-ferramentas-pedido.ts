import type { EventoMensagemRecebida, PersistenciaAtendimento } from '@contracts/index';
import type {
  ConsultaEnderecoPedido,
  RegistroFalhaEnderecoPedido,
} from '@contracts/endereco-pedido';
import type { ConsultaCatalogoAtendimento } from '@contracts/catalogo-atendimento';
import type { AssistentePedido } from './interpretar-pedido-ia';
import { prepararEnderecoPedido } from './endereco-cadastrado-pedido';
import { prepararConsultaProdutoHortifruti } from './consultar-produto-hortifruti';
import { ferramentasAguardamRetomada } from './retomar-rascunho-atendimento';
export type FerramentasPedidoAtendimento =
  | AssistentePedido
  | Readonly<{
      assistente?: AssistentePedido | undefined;
      tradutorHortifruti?: AssistentePedido | undefined;
      consultarEndereco?: ConsultaEnderecoPedido | undefined;
      consultarCatalogo?: ConsultaCatalogoAtendimento | undefined;
      registrarFalhaEndereco?: RegistroFalhaEnderecoPedido | undefined;
      registrarFalhaProduto?: ((codigo: 'CONSULTA_PRODUTO_INDISPONIVEL') => void) | undefined;
    }>;
export async function prepararFerramentasPedido(
  persistencia: PersistenciaAtendimento,
  evento: EventoMensagemRecebida,
  ferramentas?: FerramentasPedidoAtendimento,
) {
  const opcoes = typeof ferramentas === 'function' ? { assistente: ferramentas } : ferramentas;
  if (opcoes && (await ferramentasAguardamRetomada(persistencia, evento)))
    return { ia: undefined, endereco: undefined, produto: undefined };
  const hortifruti = opcoes && (await pedidoEhHortifruti(persistencia, evento));
  const assistente = hortifruti ? opcoes.tradutorHortifruti : opcoes?.assistente;
  const ia = await assistente?.(evento);
  const endereco = await prepararEnderecoPedido(
    persistencia,
    evento,
    opcoes?.consultarEndereco,
    opcoes?.registrarFalhaEndereco,
  );
  const produto = await prepararConsultaProdutoHortifruti(persistencia, evento, {
    consultar: opcoes?.consultarCatalogo,
    registrar: (codigo) => {
      opcoes?.registrarFalhaProduto?.(codigo);
    },
  });
  return { ia, endereco, produto };
}
async function pedidoEhHortifruti(
  persistencia: PersistenciaAtendimento,
  evento: EventoMensagemRecebida,
): Promise<boolean> {
  const leitura = await persistencia.executar(async (t) => {
    const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
    return pedido?.setor === 'hortifruti';
  });
  return !leitura.ok || leitura.value;
}
