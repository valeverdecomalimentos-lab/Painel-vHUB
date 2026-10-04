export const IA_STATUS_CHANNEL = 'configuracoes:ia:status';
export const IA_SALVAR_CREDENCIAL_CHANNEL = 'configuracoes:ia:salvar-credencial';
export const IA_REMOVER_CREDENCIAL_CHANNEL = 'configuracoes:ia:remover-credencial';

export const PROVEDORES_IA = ['gemini', 'openai'] as const;

export type ProvedorIa = (typeof PROVEDORES_IA)[number];

export type EstadoCredencialIa = Readonly<{
  configurada: boolean;
  atualizadaEm: string | null;
}>;

export type EstadoConfiguracaoIa = Readonly<{
  protecaoDisponivel: boolean;
  gemini: EstadoCredencialIa;
  openai: EstadoCredencialIa;
}>;

export type EntradaCredencialIa = Readonly<{
  provedor: ProvedorIa;
  chave: string;
}>;

export function validarProvedorIa(valor: unknown): ProvedorIa {
  if (valor === 'gemini' || valor === 'openai') return valor;
  throw new Error('Provedor de IA inválido.');
}

export function validarEntradaCredencialIa(valor: unknown): EntradaCredencialIa {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw new Error('Credencial de IA inválida.');
  }
  const registro = valor as Readonly<Record<string, unknown>>;
  const provedor = validarProvedorIa(registro['provedor']);
  const chave = registro['chave'];
  if (typeof chave !== 'string' || chave.trim().length < 8 || chave.trim().length > 512) {
    throw new Error('A chave deve ter entre 8 e 512 caracteres.');
  }
  return { provedor, chave: chave.trim() };
}
