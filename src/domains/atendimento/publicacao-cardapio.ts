import {
  descreverPratosCardapio,
  validarPratosCardapio,
  type PratoCardapio,
} from './pratos-cardapio';

export type PublicacaoCardapio = Readonly<{
  data: string;
  opcoesPedidos: string;
  mensagemAposConfirmacao?: string;
  pratos?: readonly PratoCardapio[];
  somenteQuentinhas?: boolean;
}>;

export function validarPublicacaoCardapio(valor: unknown): PublicacaoCardapio | null | undefined {
  if (valor === undefined || valor === null) return valor;
  if (typeof valor !== 'object' || Array.isArray(valor))
    throw new Error('Publicação do cardápio inválida.');
  const registro = valor as Record<string, unknown>;
  const { data, opcoesPedidos, mensagemAposConfirmacao } = registro;
  if (
    !registroPublicacaoValido(registro, data) ||
    !opcoesPedidosValidas(opcoesPedidos) ||
    !mensagemAposConfirmacaoValida(mensagemAposConfirmacao)
  )
    throw new Error('Informe uma data válida e até 3000 caracteres de opções de pedidos.');
  const pratos =
    registro['pratos'] === undefined ? undefined : validarPratosCardapio(registro['pratos']);
  validarTamanhoPublicacao(pratos);
  const politica = validarPoliticaQuentinhas(registro['somenteQuentinhas']);
  return {
    data,
    opcoesPedidos: opcoesPedidos.trim(),
    ...(mensagemAposConfirmacao?.trim()
      ? { mensagemAposConfirmacao: mensagemAposConfirmacao.trim() }
      : {}),
    ...(pratos === undefined ? {} : { pratos }),
    ...politica,
  };
}
function registroPublicacaoValido(
  registro: Record<string, unknown>,
  data: unknown,
): data is string {
  return (
    Object.keys(registro).every((c) =>
      ['data', 'opcoesPedidos', 'mensagemAposConfirmacao', 'pratos', 'somenteQuentinhas'].includes(
        c,
      ),
    ) && dataValida(data)
  );
}
function opcoesPedidosValidas(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length <= 3000;
}
function mensagemAposConfirmacaoValida(valor: unknown): valor is string | undefined {
  return valor === undefined || (typeof valor === 'string' && valor.trim().length <= 800);
}
function validarTamanhoPublicacao(pratos: readonly PratoCardapio[] | undefined): void {
  if (descreverPratosCardapio(pratos ?? []).length > 3000)
    throw new Error(
      'Os pratos publicados devem ter até 3000 caracteres. Reduza nomes ou opções dos pratos.',
    );
}

export function dataOperacionalAtendimento(agoraEmMs: number): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(agoraEmMs));
  const obter = (tipo: string): string => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${obter('year')}-${obter('month')}-${obter('day')}`;
}

export function cardapioEstaVigente(
  publicacao: PublicacaoCardapio | null | undefined,
  agoraEmMs: number,
): boolean {
  return (
    publicacao != null &&
    dataValida(publicacao.data) &&
    publicacao.data === dataOperacionalAtendimento(agoraEmMs)
  );
}

export function prazoPublicacaoCardapio(publicacao: PublicacaoCardapio): number {
  return Date.parse(`${publicacao.data}T23:59:59.999-03:00`);
}

function dataValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const instante = Date.parse(`${valor}T00:00:00Z`);
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === valor;
}

export function textoCardapioPublicado(
  publicacao: PublicacaoCardapio,
  legenda: string,
  comImagem: boolean,
  apresentacao: boolean | Readonly<{ destacar?: boolean; orientacao?: string }> = false,
): string {
  const { destacar, orientacao } =
    typeof apresentacao === 'boolean' ? { destacar: apresentacao, orientacao: '' } : apresentacao;
  const pratos = descreverPratosCardapio(publicacao.pratos ?? [], destacar);
  const base = legenda.trim() || 'Cardápio do dia';
  const montar = (descricao: string, titulo = base): string =>
    [titulo, descricao, orientacao].filter(Boolean).join('\n\n');
  const limite = comImagem ? 1024 : 4096;
  const completo = montar(pratos);
  if (completo.length <= limite) return completo;
  const reservaNavegacao =
    '\n\nEscolha pelo número ou nome do prato. MENU volta às opções; ATENDENTE chama a loja.';
  if (comImagem && base.length + reservaNavegacao.length > 1024)
    throw new Error('Reduza a legenda para incluir a orientação dos pratos (até 950 caracteres).');
  const nomes = descreverPratosCardapio(publicacao.pratos ?? [], destacar, true);
  const compacto = montar(nomes);
  if (compacto.length <= limite) return compacto;
  const minimo = montar(nomes, 'Cardápio do dia');
  if (minimo.length > 4096)
    throw new Error('Reduza os pratos e a orientação para até 4096 caracteres.');
  return minimo;
}

function validarPoliticaQuentinhas(valor: unknown): Pick<PublicacaoCardapio, 'somenteQuentinhas'> {
  if (valor === undefined) return {};
  if (typeof valor !== 'boolean') throw new Error('Política de quentinhas inválida.');
  return { somenteQuentinhas: valor };
}
