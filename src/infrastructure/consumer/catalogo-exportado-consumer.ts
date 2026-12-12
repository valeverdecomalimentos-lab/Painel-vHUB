import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  DOMParser,
  onErrorStopParsing,
  type Document as DocumentoXml,
  type Element as ElementoXml,
} from '@xmldom/xmldom';
import { unzipSync } from 'fflate';
import type {
  ProdutoCatalogoExportadoConsumer,
  CatalogoExportadoConsumer,
} from '@contracts/catalogo-exportado-consumer';

const LIMITE_ARQUIVO = 5 * 1024 * 1024;
const LIMITE_XML = 8 * 1024 * 1024;
const CAMINHOS = new Set(['xl/workbook.xml', 'xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml']);

export async function lerCatalogoExportadoConsumer(
  caminho: string,
): Promise<Pick<CatalogoExportadoConsumer, 'sha256' | 'produtos'>> {
  const arquivo = await readFile(caminho);
  if (arquivo.length < 100 || arquivo.length > LIMITE_ARQUIVO)
    throw new Error('O arquivo do cardápio excede o limite de 5 MB ou está vazio.');
  let totalXml = 0;
  const entradas = unzipSync(arquivo, {
    filter: (entrada) => {
      if (!CAMINHOS.has(entrada.name)) return false;
      totalXml += entrada.originalSize;
      if (totalXml > LIMITE_XML) throw new Error('O cardápio excede o limite de extração.');
      return true;
    },
  });
  return extrairCatalogo(entradas, createHash('sha256').update(arquivo).digest('hex'));
}

function extrairCatalogo(
  entradas: Record<string, Uint8Array>,
  sha256: string,
): Pick<CatalogoExportadoConsumer, 'sha256' | 'produtos'> {
  const workbook = documento(entradas['xl/workbook.xml']);
  const planilhas = workbook.getElementsByTagName('sheet');
  if (planilhas.length !== 1) throw new Error('O cardápio deve conter uma única planilha.');
  const compartilhadas = documento(entradas['xl/sharedStrings.xml']);
  const textos = Array.from(
    compartilhadas.getElementsByTagName('si'),
    (item) => item.textContent ?? '',
  );
  const planilha = documento(entradas['xl/worksheets/sheet1.xml']);
  const linhas = Array.from(planilha.getElementsByTagName('row'));
  if (linhas.length < 2 || linhas.length > 2001)
    throw new Error('O cardápio deve conter entre 1 e 2.000 produtos.');
  const primeiraLinha = linhas[0];
  if (!primeiraLinha) throw new Error('Cabeçalho do cardápio ausente.');
  const cabecalho = lerLinha(primeiraLinha, textos);
  for (const [coluna, titulo] of [
    ['C', 'Categoria (Consumer)'],
    ['D', 'Código PDV'],
    ['E', 'Produto'],
    ['F', 'Preço'],
  ] as const)
    if (cabecalho.get(coluna) !== titulo)
      throw new Error('O formato da exportação do Consumer não corresponde ao esperado.');
  const codigos = new Set<string>();
  const produtos = linhas.slice(1).map((linha) => {
    const celulas = lerLinha(linha, textos);
    return validarProduto(celulas, linha.getAttribute('r') ?? '?', codigos);
  });
  return { sha256, produtos };
}

function validarProduto(
  celulas: ReadonlyMap<string, string>,
  numeroLinha: string,
  codigos: Set<string>,
): ProdutoCatalogoExportadoConsumer {
  const codigo = celulas.get('D')?.trim() ?? '';
  const nome = celulas.get('E')?.trim() ?? '';
  const categoria = celulas.get('C')?.trim() ?? '';
  const precoTexto = celulas.get('F') ?? '';
  const preco = Number(precoTexto);
  const centavos = Math.round(preco * 100);
  const camposValidos = validarCampos(codigo, nome, categoria, precoTexto);
  const precoValido = validarPreco(preco, centavos);
  if (!camposValidos || !precoValido || codigos.has(codigo))
    throw new Error(`Produto inválido ou repetido na linha ${numeroLinha}.`);
  codigos.add(codigo);
  return { codigo, nome, categoria, precoCentavos: centavos };
}

function validarCampos(
  codigo: string,
  nome: string,
  categoria: string,
  precoTexto: string,
): boolean {
  return (
    /^[\w-]{1,64}$/u.test(codigo) &&
    nome.length > 0 &&
    nome.length <= 240 &&
    categoria.length > 0 &&
    precoTexto.length > 0
  );
}

function validarPreco(preco: number, centavos: number): boolean {
  return (
    Number.isFinite(preco) &&
    preco >= 0 &&
    Number.isSafeInteger(centavos) &&
    Math.abs(preco * 100 - centavos) <= 0.000001
  );
}

function documento(bytes: Uint8Array | undefined): DocumentoXml {
  if (!bytes || bytes.length > LIMITE_XML) throw new Error('Planilha Consumer incompleta.');
  return new DOMParser({ onError: onErrorStopParsing }).parseFromString(
    new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    'application/xml',
  );
}

function lerLinha(linha: ElementoXml, textos: readonly string[]): Map<string, string> {
  const celulas = new Map<string, string>();
  for (const celula of Array.from(linha.getElementsByTagName('c'))) {
    const referencia = celula.getAttribute('r') ?? '';
    const coluna = /^[A-Z]+/u.exec(referencia)?.[0];
    if (!coluna || celulas.has(coluna)) throw new Error('Célula inválida no cardápio.');
    const valor = celula.getElementsByTagName('v')[0]?.textContent ?? '';
    const texto = celula.getAttribute('t') === 's' ? textos[Number(valor)] : valor;
    if (texto === undefined) throw new Error('Texto inválido no cardápio.');
    celulas.set(coluna, texto);
  }
  return celulas;
}
