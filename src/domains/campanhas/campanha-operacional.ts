export type EstadoCampanha =
  'rascunho' | 'pronta' | 'em_execucao' | 'pausada' | 'cancelada' | 'concluida';

export type DestinatarioCampanha = Readonly<{ contatoId: string; incluido: boolean }>;

export type AutorizacaoTesteCampanha = Readonly<{
  expiraEmMs: number;
  hashConteudo: string;
  hashSelecao: string;
  id: string;
  telefone: string;
}>;

export type CampanhaOperacional = Readonly<{
  autorizacaoTeste?: AutorizacaoTesteCampanha;
  destinatarios: readonly DestinatarioCampanha[];
  estado: EstadoCampanha;
  id: string;
  intervaloMs: number;
  versao: number;
}>;

export type ResultadoCampanha =
  | Readonly<{ campanha: CampanhaOperacional; ok: true }>
  | Readonly<{
      codigo: 'CAMPANHA_ESTADO_INVALIDO' | 'SELECAO_VAZIA' | 'TESTE_INVALIDO';
      ok: false;
    }>;

const DURACAO_AUTORIZACAO_TESTE_MS = 60 * 60 * 1_000;
const INTERVALO_CAMPANHA_MINIMO_MS = 100;
const INTERVALO_CAMPANHA_MAXIMO_MS = 120_000;

export function criarCampanhaOperacional(
  entrada: Readonly<{ id: string; intervaloMs: number }>,
): CampanhaOperacional {
  if (
    !entrada.id.trim() ||
    !Number.isSafeInteger(entrada.intervaloMs) ||
    entrada.intervaloMs < INTERVALO_CAMPANHA_MINIMO_MS ||
    entrada.intervaloMs > INTERVALO_CAMPANHA_MAXIMO_MS
  ) {
    throw new Error('Campanha operacional inválida.');
  }
  return Object.freeze({
    ...entrada,
    destinatarios: Object.freeze([]),
    estado: 'rascunho',
    versao: 1,
  });
}

export function selecionarDestinatarios(
  campanha: CampanhaOperacional,
  destinatarios: readonly DestinatarioCampanha[],
): ResultadoCampanha {
  if (campanha.estado !== 'rascunho' && campanha.estado !== 'pronta') return estadoInvalido();
  const unicos = new Set(destinatarios.map(({ contatoId }) => contatoId));
  if (unicos.size !== destinatarios.length || [...unicos].some((id) => !id.trim())) {
    throw new Error('Seleção de campanha inválida.');
  }
  return sucesso(
    semTeste(campanha, {
      destinatarios: Object.freeze([...destinatarios]),
      estado: 'rascunho',
      versao: campanha.versao + 1,
    }),
  );
}

export function registrarTesteCampanha(
  campanha: CampanhaOperacional,
  entrada: Readonly<{
    hashConteudo: string;
    hashSelecao: string;
    id: string;
    telefone: string;
    agoraMs: number;
  }>,
): ResultadoCampanha {
  if (campanha.estado !== 'rascunho' || !possuiSelecao(campanha) || !validarTeste(entrada)) {
    return possuiSelecao(campanha)
      ? { ok: false, codigo: 'TESTE_INVALIDO' }
      : { ok: false, codigo: 'SELECAO_VAZIA' };
  }
  return sucesso({
    ...campanha,
    estado: 'pronta',
    autorizacaoTeste: Object.freeze({
      id: entrada.id,
      telefone: entrada.telefone,
      hashConteudo: entrada.hashConteudo,
      hashSelecao: entrada.hashSelecao,
      expiraEmMs: entrada.agoraMs + DURACAO_AUTORIZACAO_TESTE_MS,
    }),
    versao: campanha.versao + 1,
  });
}

export function iniciarCampanha(
  campanha: CampanhaOperacional,
  entrada: Readonly<{ agoraMs: number; hashConteudo: string; hashSelecao: string }>,
): ResultadoCampanha {
  const teste = campanha.autorizacaoTeste;
  if (
    campanha.estado !== 'pronta' ||
    teste === undefined ||
    teste.expiraEmMs <= entrada.agoraMs ||
    teste.hashConteudo !== entrada.hashConteudo ||
    teste.hashSelecao !== entrada.hashSelecao
  ) {
    return { ok: false, codigo: 'TESTE_INVALIDO' };
  }
  return sucesso(
    semTeste(campanha, {
      estado: 'em_execucao',
      versao: campanha.versao + 1,
    }),
  );
}

export function pausarCampanha(campanha: CampanhaOperacional): ResultadoCampanha {
  return campanha.estado === 'em_execucao'
    ? sucesso({ ...campanha, estado: 'pausada', versao: campanha.versao + 1 })
    : estadoInvalido();
}

export function retomarCampanha(campanha: CampanhaOperacional): ResultadoCampanha {
  return campanha.estado === 'pausada'
    ? sucesso({ ...campanha, estado: 'em_execucao', versao: campanha.versao + 1 })
    : estadoInvalido();
}

export function cancelarCampanha(campanha: CampanhaOperacional): ResultadoCampanha {
  return campanha.estado === 'rascunho' ||
    campanha.estado === 'pronta' ||
    campanha.estado === 'em_execucao' ||
    campanha.estado === 'pausada'
    ? sucesso(
        semTeste(campanha, {
          estado: 'cancelada',
          versao: campanha.versao + 1,
        }),
      )
    : estadoInvalido();
}

function possuiSelecao(campanha: CampanhaOperacional): boolean {
  return campanha.destinatarios.some(({ incluido }) => incluido);
}

function validarTeste(
  teste: Readonly<{
    hashConteudo: string;
    hashSelecao: string;
    id: string;
    telefone: string;
    agoraMs: number;
  }>,
): boolean {
  return Boolean(
    teste.id.trim() &&
    teste.telefone.trim() &&
    teste.hashConteudo.trim() &&
    teste.hashSelecao.trim() &&
    Number.isSafeInteger(teste.agoraMs),
  );
}

function estadoInvalido(): ResultadoCampanha {
  return { ok: false, codigo: 'CAMPANHA_ESTADO_INVALIDO' };
}

function sucesso(campanha: CampanhaOperacional): ResultadoCampanha {
  return { ok: true, campanha: Object.freeze(campanha) };
}

function semTeste(
  campanha: CampanhaOperacional,
  alteracoes: Readonly<Partial<Omit<CampanhaOperacional, 'autorizacaoTeste'>>>,
): CampanhaOperacional {
  const { autorizacaoTeste: _autorizacaoTeste, ...semAutorizacao } = campanha;
  return { ...semAutorizacao, ...alteracoes };
}
