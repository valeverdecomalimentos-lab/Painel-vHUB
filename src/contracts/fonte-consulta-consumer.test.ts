import { describe, expect, it } from 'vitest';
import {
  validarManifestoFonteConsultaConsumer,
  validarRespostaFonteConsultaConsumer,
  validarSolicitacaoConsultaConsumer,
} from './fonte-consulta-consumer';

const consulta = {
  lojaId: 'loja-sintetica',
  finalidade: 'endereco_cadastrado',
  chave: 'cadastro-42',
  revisaoIdentidade: 'identidade-v1',
} as const;
const origem = { fonteId: 'copia-local', tipo: 'snapshot', versaoSchema: 'consumer-v1' } as const;
const manifesto = {
  lojaId: consulta.lojaId,
  origem,
  finalidades: [consulta.finalidade],
  validadeMaximaMs: 1000,
};

describe('contrato de fontes de consulta Consumer', () => {
  it('valida contexto opaco e manifesto sem abrir conexão', () => {
    expect(validarSolicitacaoConsultaConsumer(consulta)).toEqual(consulta);
    expect(validarManifestoFonteConsultaConsumer(manifesto)).toEqual(manifesto);
  });

  it.each([
    { ...consulta, finalidade: 'financeiro_proprio' },
    { ...consulta, lojaId: '' },
    { ...consulta, chave: 'nome com endereço' },
    { ...consulta, revisaoIdentidade: '' },
    { ...consulta, token: 'segredo-sintetico' },
  ])('recusa consulta fora do escopo com erro sanitizado', (valor) => {
    expect(() => validarSolicitacaoConsultaConsumer(valor)).toThrow('Consulta Consumer inválida.');
  });

  it.each([
    { ...manifesto, finalidades: [] },
    { ...manifesto, finalidades: ['endereco_cadastrado', 'endereco_cadastrado'] },
    { ...manifesto, validadeMaximaMs: 0 },
    { ...manifesto, validadeMaximaMs: Infinity },
    { ...manifesto, origem: { ...origem, tipo: 'api_parceiro' } },
    { ...manifesto, segredo: 'segredo-sintetico' },
  ])('recusa fonte sem capacidade e validade declaradas', (valor) => {
    expect(() => validarManifestoFonteConsultaConsumer(valor)).toThrow(
      'Fonte de consulta Consumer inválida.',
    );
  });

  it.each([
    { estado: 'encontrado', identidade: 'unica', dadosEmMs: 100, dados: { codigo: '42' } },
    { estado: 'ausente', motivo: 'nao_encontrado', dadosEmMs: 100 },
    { estado: 'ausente', motivo: 'excluido', dadosEmMs: 100 },
    { estado: 'indisponivel', motivo: 'sem_conexao' },
    { estado: 'vencido', dadosEmMs: 100 },
    { estado: 'incompativel', motivo: 'identidade_ambigua' },
  ])('distingue estados sem reinterpretar ausência como falha de rede', (retorno) => {
    const valor = { consulta, origem, ...retorno };
    expect(validarRespostaFonteConsultaConsumer(valor)).toEqual(valor);
  });

  it.each([
    { estado: 'encontrado', identidade: 'ambigua', dadosEmMs: 100, dados: {} },
    { estado: 'encontrado', identidade: 'unica', dadosEmMs: -1, dados: {} },
    { estado: 'encontrado', identidade: 'unica', dadosEmMs: NaN, dados: {} },
    { estado: 'ausente', motivo: 'excluido', dadosEmMs: 100, dados: { endereco: 'antigo' } },
    { estado: 'indisponivel', motivo: 'tente_outro_cadastro' },
    { estado: 'incompativel', motivo: 'erro com segredo-sintetico' },
  ])('rejeita resultados ambíguos, inconsistentes ou com campos inesperados', (retorno) => {
    expect(() => validarRespostaFonteConsultaConsumer({ consulta, origem, ...retorno })).toThrow(
      'Resposta da fonte Consumer inválida.',
    );
  });
});
