import {
  criarCampanhaOperacional,
  selecionarDestinatarios,
} from '@domains/campanhas/campanha-operacional';
import {
  normalizarCelularCampanha,
  personalizarMensagemCampanha,
} from '@domains/campanhas/mensagem-campanha';
import type { EntradaPreparacaoCampanha } from '@contracts/campanhas';
import type { CampanhaPersistida } from '@contracts/fila-campanhas';
import type { DependenciasCampanhas, FonteCampanha } from '@contracts/operacao-campanhas';

export function prepararCampanha(
  d: DependenciasCampanhas,
  fonte: FonteCampanha,
  lojaId: string,
  entrada: EntradaPreparacaoCampanha,
): CampanhaPersistida {
  if (!fonte.vigente) throw new Error('Atualize a fonte Consumer antes de preparar uma campanha.');
  const telefoneTeste = normalizarCelularCampanha(entrada.telefoneTeste);
  if (!telefoneTeste) throw new Error('Informe um celular válido para o teste.');
  const itens = prepararSelecao(fonte, entrada);
  const operacao = selecionarDestinatarios(
    criarCampanhaOperacional({
      id: d.gerarId(),
      intervaloMs: Math.round(entrada.intervaloSegundos * 1000),
    }),
    itens.map((i) => ({ contatoId: i.telefone, incluido: true })),
  );
  if (!operacao.ok || !itens.length) throw new Error('Selecione pelo menos um cliente disponível.');
  return {
    operacao: operacao.campanha,
    lojaId,
    nomeLoja: fonte.nomeLoja,
    titulo: entrada.titulo,
    mensagem: entrada.mensagem,
    ...(entrada.arquivoId ? { arquivoId: entrada.arquivoId } : {}),
    telefoneTeste,
    snapshotId: fonte.snapshotId,
    snapshotChecksum: fonte.checksum,
    hashConteudo: d.hash(
      JSON.stringify([
        entrada.mensagem,
        entrada.arquivoId,
        fonte.nomeLoja,
        entrada.intervaloSegundos,
        telefoneTeste,
      ]),
    ),
    hashSelecao: d.hash(JSON.stringify([fonte.checksum, itens])),
    criadaEmMs: d.agora(),
    atualizadaEmMs: d.agora(),
    expiraEmMs: null,
    testeEstado: 'pendente',
    sessaoId: null,
    aviso: null,
    itens,
  };
}
function prepararSelecao(fonte: FonteCampanha, entrada: EntradaPreparacaoCampanha) {
  const ids = [...new Set(entrada.clienteIds)].sort((a, b) => a - b);
  if (ids.length !== entrada.clienteIds.length) throw new Error('Seleção de clientes duplicada.');
  return ids.map((id) => {
    const contato = fonte.contatos.find((c) => c.clienteId === id);
    if (!contato?.telefone || contato.bloqueio)
      throw new Error('A seleção contém clientes indisponíveis. Atualize a lista.');
    const texto = personalizarMensagemCampanha(entrada.mensagem, {
      nome: contato.nome,
      loja: fonte.nomeLoja,
    });
    if (texto.length > (entrada.arquivoId ? 1024 : 4096))
      throw new Error('A mensagem personalizada ultrapassa o limite. Reduza o texto.');
    return {
      clienteId: id,
      nome: contato.nome,
      telefone: contato.telefone,
      estado: 'pendente' as const,
    };
  });
}
