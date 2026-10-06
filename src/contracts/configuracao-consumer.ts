export const CONSUMER_CREDENCIAL_OBTER_CHANNEL = 'configuracoes:consumer:credencial-obter';
export const CONSUMER_CREDENCIAL_SALVAR_CHANNEL = 'configuracoes:consumer:credencial-salvar';

export type EstadoConfiguracaoConsumer = Readonly<{
  fallbackConfigurado: boolean;
  principalConfigurada: boolean;
  protecaoDisponivel: boolean;
}>;

export type CredencialFirebird = Readonly<{
  senha: string;
  usuario: string;
}>;

export type EntradaCredenciaisConsumer = Readonly<{
  fallback: CredencialFirebird | null;
  principal: CredencialFirebird;
}>;

export function validarEntradaCredenciaisConsumer(valor: unknown): EntradaCredenciaisConsumer {
  if (!ehRegistro(valor)) throw new Error('Credenciais Consumer inválidas.');
  const fallback = valor['fallback'];
  if (fallback !== null && fallback !== undefined && !ehRegistro(fallback))
    throw new Error('Credencial de fallback Consumer inválida.');
  return {
    principal: validarCredencial(valor['principal']),
    fallback: fallback === null || fallback === undefined ? null : validarCredencial(fallback),
  };
}

function validarCredencial(valor: unknown): CredencialFirebird {
  if (!ehRegistro(valor)) throw new Error('Credencial Consumer inválida.');
  const usuario = texto(valor['usuario'], 64);
  const senha = texto(valor['senha'], 512);
  if (usuario === null || !/^[A-Za-z][A-Za-z0-9_$]*$/.test(usuario) || senha === null)
    throw new Error('Usuário ou senha Consumer inválido.');
  return { senha, usuario };
}

function texto(valor: unknown, limite: number): string | null {
  if (typeof valor !== 'string') return null;
  const textoNormalizado = valor.trim();
  return textoNormalizado.length > 0 && textoNormalizado.length <= limite ? textoNormalizado : null;
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
