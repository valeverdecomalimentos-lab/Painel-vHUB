import { describe, expect, it } from 'vitest';
import {
  validarEntradaConfiguracaoAtendimento,
  validarEstadoConfiguracaoAtendimento,
  validarResultadoConfiguracaoAtendimento,
} from './configuracao-atendimento';

describe('configuração de atendimento', () => {
  it('valida e preserva saudação e nomes personalizados no contrato IPC', () => {
    const entrada = {
      nomeLoja: 'Loja',
      saudacao: '  Bom dia!  ',
      rotulos: { cardapio: '  Ofertas de hoje  ' },
    };
    expect(validarEntradaConfiguracaoAtendimento(entrada)).toEqual({
      nomeLoja: 'Loja',
      saudacao: 'Bom dia!',
      rotulos: { cardapio: 'Ofertas de hoje' },
    });
    const estado = {
      ...entrada,
      saudacao: 'Bom dia!',
      rotulos: { cardapio: 'Ofertas de hoje' },
      configurada: true,
    };
    expect(validarEstadoConfiguracaoAtendimento(estado)).toEqual(estado);
  });

  it.each([
    { saudacao: 'a'.repeat(241) },
    { rotulos: { cardapio: '' } },
    { rotulos: { cardapio: 'Uma\nOutra' } },
    { rotulos: { cardapio: 'a'.repeat(81) } },
    { rotulos: { quinta: 'Outra opção' } },
    { rotulos: null },
  ])('recusa personalização inválida %#', (personalizacao) => {
    expect(() =>
      validarEntradaConfiguracaoAtendimento({ nomeLoja: 'Loja', ...personalizacao }),
    ).toThrow();
  });
  it('normaliza o nome operacional da loja', () => {
    expect(validarEntradaConfiguracaoAtendimento({ nomeLoja: '  Mercado Central  ' })).toEqual({
      nomeLoja: 'Mercado Central',
    });
  });

  it.each([
    { nomeLoja: '' },
    { nomeLoja: 'A\nB' },
    { nomeLoja: 'a'.repeat(81) },
    { nomeLoja: 'Loja', extra: true },
    {},
  ])('recusa configuração inválida %#', (entrada) => {
    expect(() => validarEntradaConfiguracaoAtendimento(entrada)).toThrow();
  });

  it.each([
    { configurada: false, nomeLoja: null },
    { configurada: true, nomeLoja: 'Mercado Central' },
  ])('valida o estado coerente %#', (estado) => {
    expect(validarEstadoConfiguracaoAtendimento(estado)).toEqual(estado);
  });

  it.each([
    { configurada: false, nomeLoja: 'Mercado Central' },
    { configurada: true, nomeLoja: null },
    { configurada: true, nomeLoja: ' Mercado Central' },
    { configurada: true, nomeLoja: 'Mercado Central', extra: true },
    { configurada: 'sim', nomeLoja: 'Mercado Central' },
  ])('recusa estado inválido ou inconsistente %#', (estado) => {
    expect(() => validarEstadoConfiguracaoAtendimento(estado)).toThrow();
  });

  it('valida os dois resultados possíveis da operação', () => {
    expect(
      validarResultadoConfiguracaoAtendimento({
        ok: true,
        valor: { configurada: true, nomeLoja: 'Mercado Central' },
      }),
    ).toEqual({ ok: true, valor: { configurada: true, nomeLoja: 'Mercado Central' } });
    expect(
      validarResultadoConfiguracaoAtendimento({
        ok: false,
        erro: { codigo: 'FALHA_CONFIGURACAO', mensagem: 'Falha controlada.' },
      }),
    ).toEqual({
      ok: false,
      erro: { codigo: 'FALHA_CONFIGURACAO', mensagem: 'Falha controlada.' },
    });
  });

  it.each([
    null,
    { ok: true },
    { ok: true, valor: { configurada: false, nomeLoja: null }, extra: true },
    { ok: false, erro: { codigo: '', mensagem: 'Falha.' } },
    { ok: false, erro: { codigo: 'FALHA', mensagem: '' } },
    { ok: false, erro: { codigo: 'FALHA', mensagem: 'Falha.', extra: true } },
  ])('recusa resultado IPC inválido %#', (resultado) => {
    expect(() => validarResultadoConfiguracaoAtendimento(resultado)).toThrow(
      'Resposta inválida no canal de configuração do atendimento.',
    );
  });
});
