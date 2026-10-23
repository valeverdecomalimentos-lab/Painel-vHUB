import type { CampanhaOperacional } from '@domains/campanhas/campanha-operacional';
import type { ReferenciaCampanha, ResumoCampanha } from './campanhas';

export type DestinatarioPersistidoCampanha = Readonly<{
  clienteId: number;
  nome: string;
  telefone: string;
  estado:
    'pendente' | 'enviando' | 'aceito' | 'falha' | 'indeterminado' | 'bloqueado' | 'cancelado';
  motivo?: string;
  identificadorExterno?: string;
}>;
export type CampanhaPersistida = Readonly<{
  operacao: CampanhaOperacional;
  lojaId: string;
  nomeLoja: string;
  titulo: string;
  mensagem: string;
  arquivoId?: string;
  telefoneTeste: string;
  snapshotId: number;
  snapshotChecksum: string;
  hashConteudo: string;
  hashSelecao: string;
  criadaEmMs: number;
  atualizadaEmMs: number;
  expiraEmMs: number | null;
  testeEstado: ResumoCampanha['testeEstado'];
  sessaoId: string | null;
  aprovacao?: Readonly<{ operador: string; emMs: number }>;
  aviso: string | null;
  itens: readonly DestinatarioPersistidoCampanha[];
}>;
export interface RepositorioCampanhas {
  emExecucao(lojaId: string, agoraMs?: number): CampanhaPersistida | undefined;
  listar(lojaId: string): readonly CampanhaPersistida[];
  obter(lojaId: string, id: string): CampanhaPersistida;
  inserir(campanha: CampanhaPersistida): void;
  salvar(campanha: CampanhaPersistida, anterior: ReferenciaCampanha): void;
}
