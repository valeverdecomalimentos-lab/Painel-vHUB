import type { ClienteConsumer } from '@contracts/operacoes-integracoes';
import type { FonteCampanha } from '@contracts/operacao-campanhas';
import { normalizarCelularCampanha } from '@domains/campanhas/mensagem-campanha';
import { selecionarCadastroRecente } from '@domains/consumer/selecionar-cadastro-recente';
export function montarFonteCampanhas(
  entrada: Readonly<{
    clientes: readonly ClienteConsumer[];
    nomeLoja: string;
    snapshotId: number;
    checksum: string;
    backupEmMs: number | null;
    vigente: boolean;
    bloqueios: ReadonlyMap<string, string>;
  }>,
): FonteCampanha {
  const telefones = new Map<number, string | null>();
  const porTelefone = new Map<string, ClienteConsumer[]>();
  for (const c of entrada.clientes) {
    const telefone =
      [c.celular, c.telefonePrincipal, c.whatsappId]
        .map(normalizarCelularCampanha)
        .find((v) => v !== null) ?? null;
    telefones.set(c.id, telefone);
    if (telefone) porTelefone.set(telefone, [...(porTelefone.get(telefone) ?? []), c]);
  }
  return {
    nomeLoja: entrada.nomeLoja,
    snapshotId: entrada.snapshotId,
    checksum: entrada.checksum,
    vigente: entrada.vigente,
    contatos: entrada.clientes.map((c) => {
      const telefone = telefones.get(c.id) ?? null;
      const escolhido = telefone
        ? selecionarCadastroRecente(porTelefone.get(telefone) ?? [], entrada.backupEmMs)
        : undefined;
      const bloqueio =
        telefone === null
          ? 'Sem celular válido'
          : escolhido?.id !== c.id
            ? 'Telefone em outro cadastro ativo ou identidade ambígua'
            : (entrada.bloqueios.get('*') ?? entrada.bloqueios.get(telefone) ?? null);
      return { clienteId: c.id, nome: c.nome, telefone, bloqueio };
    }),
  };
}
