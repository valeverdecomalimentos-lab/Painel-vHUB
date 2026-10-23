import { describe, expect, it } from 'vitest';
import {
  validarPreparacaoCampanha,
  validarComandoCampanha,
  validarReferenciaCampanha,
} from './campanhas';
import { entradaCampanhaTeste } from '../../tests/fakes/campanhas-em-memoria';
describe('IPC de campanhas', () => {
  it('rejeita finalidade financeira, seleção vazia e confirmação ausente', () => {
    expect(() =>
      validarPreparacaoCampanha({ ...entradaCampanhaTeste, finalidade: 'cobranca' }),
    ).toThrow();
    expect(() => validarPreparacaoCampanha({ ...entradaCampanhaTeste, clienteIds: [] })).toThrow();
    expect(() =>
      validarComandoCampanha({
        id: 'd07ac12a-98c5-4ab0-8a21-e36c481affab',
        versao: 1,
        acao: 'iniciar',
      }),
    ).toThrow();
  });
  it('recusa campo extra, revisão inválida e arquivo fora do repositório', () => {
    expect(() =>
      validarReferenciaCampanha({
        id: 'd07ac12a-98c5-4ab0-8a21-e36c481affab',
        versao: 1,
        texto: 'outro',
      }),
    ).toThrow();
    expect(() =>
      validarPreparacaoCampanha({ ...entradaCampanhaTeste, arquivoId: '../imagem.png' }),
    ).toThrow();
    expect(() =>
      validarPreparacaoCampanha({ ...entradaCampanhaTeste, intervaloSegundos: 0 }),
    ).toThrow();
  });
});
