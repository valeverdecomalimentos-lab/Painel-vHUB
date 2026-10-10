import { describe, expect, it } from 'vitest';
import {
  validarConfiguracaoMonitorConsumer,
  validarResultadoMonitorConsumer,
} from './monitoramento-consumer';

const ESTADO = {
  link: null,
  consultaFinanceiraHabilitada: false,
  verificadoEmMs: null,
  backupRemotoEmMs: null,
  backupImportadoEmMs: null,
  validade: 'data_desconhecida',
  erro: null,
};
describe('contrato do monitor Consumer', () => {
  it('aceita resposta estrita e desabilita fonte por link vazio sem aceitar hosts alternativos', () => {
    expect(validarResultadoMonitorConsumer({ ok: true, valor: ESTADO })).toEqual({
      ok: true,
      valor: ESTADO,
    });
    expect(
      validarConfiguracaoMonitorConsumer({ link: ' ', consultaFinanceiraHabilitada: false }).link,
    ).toBeNull();
    expect(() =>
      validarConfiguracaoMonitorConsumer({
        link: 'https://drive.google.com.evil.test/drive/folders/teste',
        consultaFinanceiraHabilitada: true,
      }),
    ).toThrow();
  });
  it.each([
    { ok: true, valor: { ...ESTADO, backupImportadoEmMs: NaN } },
    { ok: true, valor: { ...ESTADO, validade: 'ignorar_limite' } },
    { ok: true, valor: { ...ESTADO, senha: 'não permitido' } },
    { ok: true, valor: ESTADO, extra: true },
    { ok: false, erro: { codigo: '', mensagem: 'erro' } },
  ])('recusa envelope ou estado não contratados %j', (entrada) => {
    expect(() => validarResultadoMonitorConsumer(entrada)).toThrow();
  });
});
