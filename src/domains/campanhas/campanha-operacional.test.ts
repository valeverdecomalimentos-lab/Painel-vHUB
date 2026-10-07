import { describe, expect, it } from 'vitest';
import {
  cancelarCampanha,
  criarCampanhaOperacional,
  iniciarCampanha,
  pausarCampanha,
  registrarTesteCampanha,
  retomarCampanha,
  selecionarDestinatarios,
} from './campanha-operacional';

const teste = {
  agoraMs: 100,
  hashConteudo: 'conteudo-a',
  hashSelecao: 'selecao-a',
  id: 'teste-1',
  telefone: '5511999999999',
};

describe('campanha operacional', () => {
  it.each([100, 120_000])('aceita intervalo operacional limite de %i ms', (intervaloMs) => {
    expect(criarCampanhaOperacional({ id: 'campanha-1', intervaloMs }).intervaloMs).toBe(
      intervaloMs,
    );
  });

  it.each([99, 120_001, 100.5])('recusa intervalo fora da faixa: %i ms', (intervaloMs) => {
    expect(() => criarCampanhaOperacional({ id: 'campanha-1', intervaloMs })).toThrow(
      'Campanha operacional inválida.',
    );
  });
  it('exige seleção, teste vigente e consome a autorização ao iniciar', () => {
    const rascunho = criarCampanhaOperacional({ id: 'campanha-1', intervaloMs: 1_000 });
    const selecionada = selecionarDestinatarios(rascunho, [
      { contatoId: 'contato-1', incluido: true },
    ]);
    if (!selecionada.ok) throw new Error('Seleção deveria ser válida.');
    const pronta = registrarTesteCampanha(selecionada.campanha, teste);
    if (!pronta.ok) throw new Error('Teste deveria ser válido.');

    expect(
      iniciarCampanha(pronta.campanha, {
        agoraMs: 200,
        hashConteudo: 'outro',
        hashSelecao: 'selecao-a',
      }),
    ).toEqual({ ok: false, codigo: 'TESTE_INVALIDO' });
    const iniciada = iniciarCampanha(pronta.campanha, {
      agoraMs: 200,
      hashConteudo: 'conteudo-a',
      hashSelecao: 'selecao-a',
    });
    expect(iniciada).toMatchObject({ ok: true, campanha: { estado: 'em_execucao' } });
    if (iniciada.ok) expect(iniciada.campanha).not.toHaveProperty('autorizacaoTeste');
  });

  it('pausa, retoma e cancela sem permitir retorno após cancelamento', () => {
    const campanha = criarCampanhaOperacional({ id: 'campanha-1', intervaloMs: 1_000 });
    const selecionada = selecionarDestinatarios(campanha, [
      { contatoId: 'contato-1', incluido: true },
    ]);
    if (!selecionada.ok) throw new Error('Seleção deveria ser válida.');
    const pronta = registrarTesteCampanha(selecionada.campanha, teste);
    if (!pronta.ok) throw new Error('Teste deveria ser válido.');
    const iniciada = iniciarCampanha(pronta.campanha, {
      agoraMs: 200,
      hashConteudo: 'conteudo-a',
      hashSelecao: 'selecao-a',
    });
    if (!iniciada.ok) throw new Error('Início deveria ser válido.');
    const pausada = pausarCampanha(iniciada.campanha);
    if (!pausada.ok) throw new Error('Pausa deveria ser válida.');
    const retomada = retomarCampanha(pausada.campanha);
    if (!retomada.ok) throw new Error('Retomada deveria ser válida.');
    const cancelada = cancelarCampanha(retomada.campanha);
    if (!cancelada.ok) throw new Error('Cancelamento deveria ser válido.');
    expect(retomarCampanha(cancelada.campanha)).toEqual({
      ok: false,
      codigo: 'CAMPANHA_ESTADO_INVALIDO',
    });
  });
});
