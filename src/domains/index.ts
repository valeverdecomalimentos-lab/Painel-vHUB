export {
  DURACAO_CONVERSA_PADRAO_MS,
  avaliarDisponibilidadeProduto,
  avaliarGateEntradaAtendimento,
  criarMenuAtendimento,
  decidirEntradaAtendimento,
  resolverOpcaoMenu,
} from './atendimento/menu-atendimento';
export type {
  CodigoOpcaoMenu,
  ConfiguracaoMenuAtendimento,
  ConversaAtendimento,
  DecisaoEntrada,
  DecisaoGateEntrada,
  DisponibilidadeProduto,
  EntradaPermitidaAtendimento,
  ErroMenuAtendimento,
  EstadoConversaAtendimento,
  EventoEntradaAtendimento,
  EvidenciaEstoqueProduto,
  MenuAtendimento,
  OpcaoMenuAtendimento,
} from './atendimento/menu-atendimento';
export {
  aplicarOptOut,
  aplicarReentradaExplicita,
  criarConfirmacaoOptOut,
  criarMenuPreferenciasMensagem,
  criarPreferenciasIniciaisAutorizadas,
  criarPreferenciasDesconhecidas,
  podeReceberMensagemProativa,
  resolverComandoOptOut,
} from './atendimento/preferencias-mensagem';
export {
  cancelarCampanha,
  criarCampanhaOperacional,
  iniciarCampanha,
  pausarCampanha,
  registrarTesteCampanha,
  retomarCampanha,
  selecionarDestinatarios,
} from './campanhas/campanha-operacional';
export { avaliarOportunidadeRetencao } from './retencao/avaliar-oportunidade-retencao';
export type {
  CompraRetencao,
  EntradaRetencao,
  OportunidadeRetencao,
  ProdutoSugerivel,
  ResultadoRetencao,
} from './retencao/avaliar-oportunidade-retencao';
export type {
  AutorizacaoTesteCampanha,
  CampanhaOperacional,
  DestinatarioCampanha,
  EstadoCampanha,
  ResultadoCampanha,
} from './campanhas/campanha-operacional';
export type {
  EscopoOptOut,
  EstadoPreferencia,
  FinalidadeProativa,
  MenuPreferenciasMensagem,
  PreferenciasMensagem,
} from './atendimento/preferencias-mensagem';
