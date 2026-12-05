import { describe, expect, it } from 'vitest';
import {
  criarPerfilLoja,
  validarPerfilLoja,
  validarResultadoPerfilLoja,
  validarResultadoLogoLoja,
  validarResultadoImpressao,
  validarListaImpressoras,
} from './perfil-loja';

describe('perfil de loja na fronteira IPC', () => {
  it('perfil antigo mantém impressão manual e política nova exige impressora explícita', () => {
    const antigo = criarPerfilLoja();
    expect(validarPerfilLoja(antigo).impressaoAutomaticaPedidos).toBeUndefined();
    expect(() => validarPerfilLoja({ ...antigo, impressaoAutomaticaPedidos: true })).toThrow(
      'impressora',
    );
    expect(
      validarPerfilLoja({
        ...antigo,
        impressoraNome: 'COZINHA',
        impressaoAutomaticaPedidos: true,
      }).impressaoAutomaticaPedidos,
    ).toBe(true);
    expect(() =>
      validarPerfilLoja({
        ...antigo,
        impressoraNome: 'COZINHA',
        impressaoAutomaticaPedidos: 'true',
      }),
    ).toThrow('Política');
  });

  it('perfil antigo ganha modo diálogo sem reescrita; nome interno não é normalizado', () => {
    const { impressoraNome: _nome, ...antigo } = criarPerfilLoja();
    expect(validarPerfilLoja(antigo).impressoraNome).toBeNull();
    expect(Object.hasOwn(antigo, 'impressoraNome')).toBe(false);
    expect(validarPerfilLoja({ ...antigo, impressoraNome: ' Fila térmica ' }).impressoraNome).toBe(
      ' Fila térmica ',
    );
  });
  it.each(['', ' ', 'x'.repeat(257), 'fila\nNova', 1, false, undefined])(
    'recusa impressora inválida %#',
    (impressoraNome) => {
      expect(() => validarPerfilLoja({ ...criarPerfilLoja(), impressoraNome })).toThrow();
    },
  );
  it.each([
    null,
    [{ nome: 'Fila', nomeExibido: 'Nome', opcoes: {} }],
    [{ nome: '', nomeExibido: 'Nome' }],
    Array.from({ length: 201 }, () => ({ nome: 'Fila', nomeExibido: 'Fila' })),
    [
      { nome: 'Fila', nomeExibido: '1' },
      { nome: 'Fila', nomeExibido: '2' },
    ],
  ])('catálogo rejeita excesso, campos brutos e nome ambíguo %#', (lista) => {
    expect(() => validarListaImpressoras(lista)).toThrow();
  });
  it('normaliza textos e preserva defaults sem dado de exemplo real', () => {
    expect(validarPerfilLoja({ ...criarPerfilLoja(), nomeLoja: ' Minha loja ' }).nomeLoja).toBe(
      'Minha loja',
    );
    expect(criarPerfilLoja().logo).toBeNull();
    expect(criarPerfilLoja().formatoImpressao).toBe('80mm');
  });
  it.each([
    { nomeLoja: '' },
    { nomeLoja: 'x'.repeat(81) },
    { telefone: 'abc\n123' },
    { paleta: 'css-arbitrario' },
    { formatoImpressao: 'escpos' },
    { email: 'sem-arroba' },
    { lojaId: 'outra' },
    { logo: { arquivoId: '../foto.png', nomeArquivo: 'logo.png' } },
    {
      logo: {
        arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
        nomeArquivo: 'pasta/foto.png',
      },
    },
  ])('recusa campos não contratados ou inválidos', (campos) => {
    expect(() => validarPerfilLoja({ ...criarPerfilLoja(), ...campos })).toThrow();
  });
  it('recusa URL externa e SVG em respostas da logo', () => {
    const logo = { arquivoId: '123e4567-e89b-12d3-a456-426614174000.png', nomeArquivo: 'foto.png' };
    for (const previewDataUrl of ['https://site/logo.png', 'data:image/svg+xml;base64,AA==']) {
      expect(() =>
        validarResultadoLogoLoja({ ok: true, valor: { ...logo, previewDataUrl } }),
      ).toThrow();
      expect(() =>
        validarResultadoPerfilLoja({
          ok: true,
          valor: { perfil: criarPerfilLoja(), logoPreviewDataUrl: previewDataUrl },
        }),
      ).toThrow();
    }
  });
  it('aceita somente estados explícitos de impressão e erro limitado', () => {
    expect(validarResultadoImpressao({ ok: true, valor: { estado: 'cancelada' } })).toEqual({
      ok: true,
      valor: { estado: 'cancelada' },
    });
    expect(() =>
      validarResultadoImpressao({ ok: true, valor: { estado: 'impressa_fisicamente' } }),
    ).toThrow();
    expect(() =>
      validarResultadoImpressao({ ok: false, erro: { codigo: 'X', mensagem: 'x'.repeat(241) } }),
    ).toThrow();
  });
});
