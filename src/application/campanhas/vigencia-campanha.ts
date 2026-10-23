import type { CampanhaPersistida } from '@contracts/fila-campanhas';
import type { DependenciasCampanhas } from '@contracts/operacao-campanhas';
import type { ResumoCampanha } from '@contracts/campanhas';
import { personalizarMensagemCampanha } from '@domains/campanhas/mensagem-campanha';

export async function conferirFonteCampanha(
  d: DependenciasCampanhas,
  c: CampanhaPersistida,
): Promise<void> {
  const fonte = await d.fonte(c.lojaId);
  if (!fonte.vigente || fonte.checksum !== c.snapshotChecksum || fonte.nomeLoja !== c.nomeLoja)
    throw new Error('A fonte ou o nome da loja mudou. Prepare e teste novamente.');
}
export function textoCampanha(c: CampanhaPersistida, nome: string): string {
  return personalizarMensagemCampanha(c.mensagem, { nome, loja: c.nomeLoja });
}
export function resumirCampanha(c: CampanhaPersistida): ResumoCampanha {
  const contar = (estado: CampanhaPersistida['itens'][number]['estado']) =>
    c.itens.filter((i) => i.estado === estado).length;
  return {
    id: c.operacao.id,
    versao: c.operacao.versao,
    titulo: c.titulo,
    estado: c.operacao.estado,
    total: c.itens.length,
    pendentes: contar('pendente') + contar('enviando'),
    aceitos: contar('aceito'),
    falhas: contar('falha'),
    indeterminados: contar('indeterminado'),
    bloqueados: contar('bloqueado'),
    cancelados: contar('cancelado'),
    testeEstado: c.testeEstado,
    telefoneTesteMascarado: `•••• ${c.telefoneTeste.slice(-4)}`,
    previa: textoCampanha(c, c.itens[0]?.nome ?? ''),
    intervaloSegundos: c.operacao.intervaloMs / 1000,
    expiraEmMs: c.expiraEmMs,
    aviso: c.aviso,
    resultados: c.itens.map((i) => ({
      clienteId: i.clienteId,
      nome: i.nome,
      telefoneMascarado: `•••• ${i.telefone.slice(-4)}`,
      estado: i.estado,
      motivo: i.motivo ?? null,
    })),
  };
}
