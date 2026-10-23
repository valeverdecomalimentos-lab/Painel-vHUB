import type { RepositorioCampanhas } from './fila-campanhas';

export type ContatoFonteCampanha = Readonly<{
  clienteId: number;
  nome: string;
  telefone: string | null;
  bloqueio: string | null;
}>;
export type FonteCampanha = Readonly<{
  nomeLoja: string;
  snapshotId: number;
  checksum: string;
  vigente: boolean;
  contatos: readonly ContatoFonteCampanha[];
}>;
export type SaidaCampanha = Readonly<{
  lojaId: string;
  contatoId: string;
  sessaoId: string;
  validaAteEmMs: number;
  texto: string;
  arquivoId?: string;
}>;
export type DependenciasCampanhas = Readonly<{
  operador: () => string;
  repositorio: RepositorioCampanhas;
  fonte: (lojaId: string) => Promise<FonteCampanha>;
  bloqueioTelefone: (lojaId: string, telefone: string) => Promise<string | null>;
  sessao: (lojaId: string) => string | null;
  enviar: (
    saida: SaidaCampanha,
    verificar: () => Promise<boolean>,
  ) => Promise<Readonly<{ identificadorExterno?: string }>>;
  codigoErro: (erro: unknown) => string;
  agora: () => number;
  gerarId: () => string;
  hash: (texto: string) => string;
}>;
