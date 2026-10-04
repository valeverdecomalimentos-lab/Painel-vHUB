import { existsSync, readdirSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import type { DiagnosticoFirebird } from '@contracts/operacoes-integracoes';

type EntradaDiretorio = Readonly<{ name: string; isDirectory: () => boolean }>;

export type FerramentasFirebird = Readonly<{ gbak: string; isql: string }>;

type DependenciasDiagnostico = Readonly<{
  ambiente?: NodeJS.ProcessEnv;
  existe?: (caminho: string) => boolean;
  listar?: (caminho: string) => EntradaDiretorio[];
  plataforma?: NodeJS.Platform;
}>;

export function diagnosticarFirebird(
  dependencias: DependenciasDiagnostico = {},
): DiagnosticoFirebird {
  const ferramentas = encontrarFerramentasFirebird(dependencias);
  if (ferramentas !== null) {
    return {
      disponivel: true,
      versaoPrincipal: ferramentas.versaoPrincipal,
      diretorioBinarios: dirname(ferramentas.gbak),
      detalhe: 'gbak e isql disponíveis para leitura isolada de backup.',
    };
  }
  return {
    disponivel: false,
    versaoPrincipal: null,
    diretorioBinarios: null,
    detalhe: 'Firebird 4 ou 5 não encontrado. Informe FIREBIRD_HOME ou instale as ferramentas.',
  };
}

export function encontrarFerramentasFirebird(
  dependencias: DependenciasDiagnostico = {},
): Readonly<FerramentasFirebird & { versaoPrincipal: 4 | 5 | null }> | null {
  const ambiente = dependencias.ambiente ?? process.env;
  const existe = dependencias.existe ?? existsSync;
  const listar =
    dependencias.listar ?? ((caminho) => readdirSync(caminho, { withFileTypes: true }));
  const plataforma = dependencias.plataforma ?? process.platform;
  const candidatos = obterCandidatos(ambiente, listar, plataforma);

  for (const candidato of candidatos) {
    const ferramentas = localizarFerramentasFirebird(candidato, existe);
    if (ferramentas === null) continue;

    const versao = obterVersaoPrincipal(candidato);
    if (versao === null && !ehDiretorioExplicito(candidato, ambiente)) continue;
    return { ...ferramentas, versaoPrincipal: versao };
  }

  return null;
}

function obterCandidatos(
  ambiente: NodeJS.ProcessEnv,
  listar: (caminho: string) => EntradaDiretorio[],
  plataforma: NodeJS.Platform,
): string[] {
  const raizesPrograma = valoresUnicos([
    ambiente['ProgramW6432'],
    ambiente['ProgramFiles'],
    ambiente['PROGRAMFILES'],
    ambiente['ProgramFiles(x86)'],
    ambiente['PROGRAMFILES(X86)'],
    plataforma === 'win32' ? 'C:\\Program Files' : undefined,
    plataforma === 'win32' ? 'C:\\Program Files (x86)' : undefined,
  ]);
  const convencionais: string[] = [];

  for (const raiz of raizesPrograma) {
    const raizFirebird = join(raiz, 'Firebird');
    for (const pasta of ['Firebird_5_0', 'Firebird_5.0', 'Firebird_4_0', 'Firebird_4.0']) {
      convencionais.push(join(raizFirebird, pasta));
    }
    try {
      convencionais.push(
        ...listar(raizFirebird)
          .filter(
            (entrada) =>
              entrada.isDirectory() &&
              /^Firebird[_ .-]?[45](?:[_ .-]|$)/i.exec(entrada.name) !== null,
          )
          .map((entrada) => join(raizFirebird, entrada.name))
          .sort(
            (esquerda, direita) =>
              (obterVersaoPrincipal(direita) ?? 0) - (obterVersaoPrincipal(esquerda) ?? 0),
          ),
      );
    } catch {
      continue;
    }
  }

  const noPath = (ambiente['PATH'] ?? '')
    .split(delimiter)
    .filter((entrada) => /firebird/i.test(entrada) && /(?:^|[^0-9])[45](?:[^0-9]|$)/.test(entrada));
  return valoresUnicos([
    ambiente['CONSUMER_FIREBIRD_HOME'],
    ambiente['FIREBIRD_HOME'],
    ...convencionais,
    ...noPath,
  ]);
}

function localizarFerramentasFirebird(
  diretorio: string,
  existe: (caminho: string) => boolean,
): Readonly<{ gbak: string; isql: string }> | null {
  for (const candidato of [diretorio, join(diretorio, 'bin')]) {
    const gbak = join(candidato, 'gbak.exe');
    const isql = join(candidato, 'isql.exe');
    if (existe(gbak) && existe(isql)) return { gbak, isql };
  }
  return null;
}

function obterVersaoPrincipal(valor: string): 4 | 5 | null {
  const resultado = /(?:firebird|WI-V|LI-V)[_\s-]*([45])(?:[._-]|\b)/i.exec(valor)?.[1];
  return resultado === '4' ? 4 : resultado === '5' ? 5 : null;
}

function ehDiretorioExplicito(candidato: string, ambiente: NodeJS.ProcessEnv): boolean {
  return valoresUnicos([ambiente['CONSUMER_FIREBIRD_HOME'], ambiente['FIREBIRD_HOME']]).includes(
    candidato,
  );
}

function valoresUnicos(valores: (string | undefined)[]): string[] {
  return [
    ...new Set(
      valores.filter((valor): valor is string => Boolean(valor)).map((valor) => resolve(valor)),
    ),
  ];
}
