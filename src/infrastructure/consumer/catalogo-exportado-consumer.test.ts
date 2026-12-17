import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { lerCatalogoExportadoConsumer } from './catalogo-exportado-consumer';

const caminhoReal = join(process.cwd(), 'test-results', 'cardapioConsumer-20261212-0935.xlsx');

function criarArquivo(
  codigo = '00401',
  preco = '24.899999999999999',
): {
  caminho: string;
  limpar: () => void;
} {
  const pasta = mkdtempSync(join(tmpdir(), 'vhub-cardapio-'));
  const caminho = join(pasta, 'cardapio.xlsx');
  const texto = new TextEncoder();
  const workbook = '<workbook><sheets><sheet name="Sheet 1"/></sheets></workbook>';
  const strings = [
    'Categoria (Consumer)',
    'Código PDV',
    'Produto',
    'Preço',
    'Restaurante',
    'QT Bisteca Suina',
  ];
  const compartilhadas = `<sst>${strings.map((valor) => `<si><t>${valor}</t></si>`).join('')}</sst>`;
  const planilha = `<worksheet><sheetData>
    <row r="1"><c r="C1" t="s"><v>0</v></c><c r="D1" t="s"><v>1</v></c><c r="E1" t="s"><v>2</v></c><c r="F1" t="s"><v>3</v></c></row>
    <row r="2"><c r="C2" t="s"><v>4</v></c><c r="D2"><v>${codigo}</v></c><c r="E2" t="s"><v>5</v></c><c r="F2"><v>${preco}</v></c></row>
  </sheetData></worksheet>`;
  writeFileSync(
    caminho,
    zipSync({
      'xl/workbook.xml': texto.encode(workbook),
      'xl/sharedStrings.xml': texto.encode(compartilhadas),
      'xl/worksheets/sheet1.xml': texto.encode(planilha),
    }),
  );
  return {
    caminho,
    limpar: () => {
      rmSync(pasta, { recursive: true, force: true });
    },
  };
}

it('preserva o código como texto e converte ruído decimal em centavos', async () => {
  const arquivo = criarArquivo();
  try {
    const catalogo = await lerCatalogoExportadoConsumer(arquivo.caminho);
    expect(catalogo.produtos).toEqual([
      { codigo: '00401', nome: 'QT Bisteca Suina', categoria: 'Restaurante', precoCentavos: 2490 },
    ]);
    expect(catalogo.sha256).toMatch(/^[0-9a-f]{64}$/u);
  } finally {
    arquivo.limpar();
  }
});

it('recusa preço com mais de dois centavos', async () => {
  const arquivo = criarArquivo('401', '24.999');
  try {
    await expect(lerCatalogoExportadoConsumer(arquivo.caminho)).rejects.toThrow('Produto inválido');
  } finally {
    arquivo.limpar();
  }
});

it.skipIf(!existsSync(caminhoReal))('valida a exportação local de teste do Consumer', async () => {
  const catalogo = await lerCatalogoExportadoConsumer(caminhoReal);
  expect(catalogo.produtos).toHaveLength(516);
  expect(catalogo.produtos.find((produto) => produto.codigo === '401')).toMatchObject({
    nome: 'QT Bisteca Suina',
    precoCentavos: 2490,
  });
});
