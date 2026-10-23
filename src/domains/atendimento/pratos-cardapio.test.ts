import { describe, expect, it } from 'vitest';
import {
  descreverPratosCardapio,
  validarPratosCardapio,
  type PratoCardapio,
} from './pratos-cardapio';
import { textoCardapioPublicado, validarPublicacaoCardapio } from './publicacao-cardapio';

const prato: PratoCardapio = {
  id: 'bisteca',
  nome: 'Bisteca suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Purê', 'Pirão'],
  opcoesSalada: ['Verde', 'Mista'],
};
const publicacao = {
  data: '2026-10-11',
  opcoesPedidos: 'Confirme o endereço para delivery.',
  pratos: [prato],
};

describe('slots do cardápio', () => {
  it('preserva opções editáveis e aceita guarnição não incluída sem opções', () => {
    expect(validarPratosCardapio([prato])).toEqual([prato]);
    expect(
      validarPratosCardapio([{ ...prato, incluiGuarnicao: false, opcoesGuarnicao: [] }]),
    ).toHaveLength(1);
  });
  it.each([
    { ...prato, nome: '' },
    { ...prato, id: '../prato' },
    { ...prato, opcoesSalada: [] },
    { ...prato, opcoesGuarnicao: [] },
    { ...prato, opcoesSalada: ['Verde', 'verde'] },
    { ...prato, acompanhamentos: ['Feijão\nArroz'] },
    { ...prato, estoque: 1 },
  ])('recusa prato inválido sem relaxar salada ou guarnição', (entrada) => {
    expect(() => validarPratosCardapio([entrada])).toThrow();
  });
  it('recusa ids duplicados e excesso de slots', () => {
    expect(() => validarPratosCardapio([prato, prato])).toThrow();
    expect(() =>
      validarPratosCardapio(Array.from({ length: 21 }, (_, i) => ({ ...prato, id: String(i) }))),
    ).toThrow();
  });
  it('oculta pratos não publicados e nunca oferece guarnição de prato que não inclui', () => {
    const texto = descreverPratosCardapio([
      { ...prato, incluiGuarnicao: false },
      { ...prato, id: 'oculto', nome: 'Oculto', publicado: false },
    ]);
    expect(texto).toContain('Salada incluída');
    expect(texto).toContain('Verde ou Mista');
    expect(texto).not.toContain('Purê');
    expect(texto).not.toContain('Oculto');
  });
  it('mantém publicações antigas compatíveis e limita o texto final', () => {
    expect(validarPublicacaoCardapio({ data: publicacao.data, opcoesPedidos: '' })).toEqual({
      data: publicacao.data,
      opcoesPedidos: '',
    });
    expect(
      validarPublicacaoCardapio({ ...publicacao, opcoesPedidos: 'x'.repeat(3000) }),
    ).toBeDefined();
    expect(textoCardapioPublicado(publicacao, 'Bom dia!', false)).toContain('Purê ou Pirão');
  });
  it('legenda longa preserva nomes ativos e usa resumo antes de retirar a legenda personalizada', () => {
    expect(textoCardapioPublicado(publicacao, 'Bom dia!', true)).toContain('Bisteca suína');
    const legenda = textoCardapioPublicado(publicacao, 'x'.repeat(930), true);
    expect(legenda.length).toBeLessThanOrEqual(1024);
    expect(legenda).toContain('1. Bisteca suína');
    expect(legenda).not.toContain('envie 2');
    const whatsapp = textoCardapioPublicado(publicacao, 'Pratos de hoje', false, true);
    expect(whatsapp).toContain('*1. Bisteca suína*');
    expect(() => textoCardapioPublicado(publicacao, 'x'.repeat(1024), true)).toThrow();
  });
  it('contabiliza a orientação na legenda e numera somente os slots ativos', () => {
    const pratos = Array.from({ length: 10 }, (_, i) => ({
      ...prato,
      id: `slot-${String(i)}`,
      nome: `Opção ${String(i + 1)}`,
      publicado: [1, 5, 9].includes(i),
    }));
    const texto = textoCardapioPublicado({ ...publicacao, pratos }, 'x'.repeat(800), true, {
      destacar: true,
      orientacao: 'Envie o número ou o nome. MENU volta ao início. ATENDENTE chama a loja.',
    });
    expect(texto.length).toBeLessThanOrEqual(1024);
    expect(texto).toContain('*1. Opção 2*\n*2. Opção 6*\n*3. Opção 10*');
    expect(texto).not.toContain('Opção 1*');
    expect(texto).not.toContain('Acompanha:');
    expect(texto).toContain('Envie o número ou o nome');
  });
  it('preserva todos os nomes quando nem a lista resumida cabe em legenda de imagem', () => {
    const pratos = Array.from({ length: 14 }, (_, i) => ({
      ...prato,
      id: `slot-${String(i)}`,
      nome: `${String(i)}${'a'.repeat(79 - String(i).length)}`,
      acompanhamentos: [],
      incluiGuarnicao: false,
      opcoesGuarnicao: [],
      opcoesSalada: ['Verde'],
    }));
    const pub = { ...publicacao, pratos, opcoesPedidos: '' };
    expect(validarPublicacaoCardapio(pub)).toBeDefined();
    const texto = textoCardapioPublicado(pub, '', true, {
      destacar: true,
      orientacao: 'Envie o número ou nome.',
    });
    expect(texto.length).toBeGreaterThan(1024);
    expect(texto.length).toBeLessThanOrEqual(4096);
    for (const p of pratos) expect(texto).toContain(p.nome);
  });
});
