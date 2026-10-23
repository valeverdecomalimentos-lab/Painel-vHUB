import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
export type ContextoConsumer = Readonly<{
  notificar?: (mensagem: string) => void;
  falha: <T>(erro: unknown, codigo: string, mensagem: string) => ResultadoOperacao<T>;
  lojaAtiva: () => Promise<string>;
  sucesso: <T>(valor: T) => ResultadoOperacao<T>;
  validarAtivo: () => void;
}>;
