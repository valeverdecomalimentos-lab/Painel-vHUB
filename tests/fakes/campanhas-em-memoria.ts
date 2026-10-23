import { createHash, randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import type { CampanhaPersistida, RepositorioCampanhas } from '../../src/contracts/fila-campanhas';
import type { DependenciasCampanhas, FonteCampanha } from '../../src/contracts/operacao-campanhas';

export class CampanhasEmMemoria implements RepositorioCampanhas {
  readonly registros = new Map<string, CampanhaPersistida>();
  emExecucao(loja: string, agora?: number) {
    return this.listar(loja).find(
      (c) =>
        c.operacao.estado === 'em_execucao' &&
        (agora === undefined || c.atualizadaEmMs + c.operacao.intervaloMs <= agora),
    );
  }
  listar(loja: string) {
    return [...this.registros.values()].filter((c) => c.lojaId === loja);
  }
  obter(loja: string, id: string) {
    const c = this.registros.get(id);
    if (c?.lojaId !== loja) throw new Error('Campanha ausente.');
    return structuredClone(c);
  }
  inserir(c: CampanhaPersistida) {
    this.registros.set(c.operacao.id, structuredClone(c));
  }
  salvar(c: CampanhaPersistida, ref: Readonly<{ id: string; versao: number }>) {
    if (this.obter(c.lojaId, ref.id).operacao.versao !== ref.versao)
      throw new Error('Revisão divergente.');
    this.inserir(c);
  }
}
export function cenarioCampanhas() {
  let agora = Date.parse('2026-10-23T10:00:00-03:00');
  let sessao: string | null = 'sessao-1';
  let fonte: FonteCampanha = {
    nomeLoja: 'Loja de teste',
    snapshotId: 1,
    checksum: 'a'.repeat(64),
    vigente: true,
    contatos: [
      { clienteId: 1, nome: 'Cliente Sintético A', telefone: '5511999999901', bloqueio: null },
      { clienteId: 2, nome: 'Cliente Sintético B', telefone: '5511999999902', bloqueio: null },
    ],
  };
  const repositorio = new CampanhasEmMemoria();
  const enviar = vi
    .fn<DependenciasCampanhas['enviar']>()
    .mockImplementation(async (_saida, verificar) => {
      if (!(await verificar())) throw new Error('MENSAGEM_INVALIDA');
      return { identificadorExterno: 'aceite-simulado' };
    });
  const d: DependenciasCampanhas = {
    operador: () => 'Operador sintético',
    repositorio,
    gerarId: randomUUID,
    hash: (texto) => createHash('sha256').update(texto).digest('hex'),
    fonte: () => Promise.resolve(fonte),
    bloqueioTelefone: (_loja, telefone) =>
      Promise.resolve(fonte.contatos.find((c) => c.telefone === telefone)?.bloqueio ?? null),
    agora: () => agora,
    sessao: () => sessao,
    enviar,
    codigoErro: (e) => (e instanceof Error ? e.message : 'RESULTADO_INDETERMINADO'),
  };
  return {
    d,
    repositorio,
    enviar,
    avancar: (ms = 1000) => {
      agora += ms;
    },
    mudarFonte: (alteracoes: Partial<FonteCampanha>) => {
      fonte = { ...fonte, ...alteracoes };
    },
    mudarSessao: (valor: string | null) => {
      sessao = valor;
    },
    bloquear: () => {
      fonte = { ...fonte, contatos: fonte.contatos.map((c) => ({ ...c, bloqueio: 'Opt-out' })) };
    },
  };
}
export const entradaCampanhaTeste = {
  titulo: 'Fim de semana sintético',
  mensagem: 'Olá, {{primeiro_nome}}! Confira as novidades da {{loja}}.',
  clienteIds: [1, 2],
  intervaloSegundos: 0.1,
  telefoneTeste: '11999999903',
};
