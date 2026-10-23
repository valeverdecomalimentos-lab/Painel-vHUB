import { describe, expect, it, vi } from 'vitest';
import { cenarioCampanhas, entradaCampanhaTeste } from '../../../tests/fakes/campanhas-em-memoria';
import { GerenciarCampanhas } from './gerenciar-campanhas';
import { ExecutarFilaCampanhas } from './executar-fila-campanhas';
import type { ResumoCampanha } from '@contracts/campanhas';

async function campanhaIniciada(c = cenarioCampanhas()) {
  const gerencia = new GerenciarCampanhas(c.d);
  const previa = await gerencia.preparar('loja-a', entradaCampanhaTeste);
  const teste = await gerencia.testar('loja-a', previa);
  const iniciada = await gerencia.comandar(
    'loja-a',
    { id: teste.id, versao: teste.versao, acao: 'iniciar', confirmado: true },
    'operador-teste',
  );
  c.enviar.mockClear();
  c.avancar();
  return { ...c, gerencia, iniciada, executor: new ExecutarFilaCampanhas(c.d) };
}
function comando(c: ResumoCampanha, acao: 'pausar' | 'retomar' | 'cancelar' | 'iniciar') {
  return { id: c.id, versao: c.versao, acao, confirmado: true as const };
}
describe('Campanhas manuais', () => {
  it('cancelamento durante uma reserva sem envio termina como cancelado no relatório', async () => {
    const c = await campanhaIniciada();
    c.enviar.mockImplementationOnce(async () => {
      const atual = c.repositorio.obter('loja-a', c.iniciada.id);
      await c.gerencia.comandar(
        'loja-a',
        {
          id: atual.operacao.id,
          versao: atual.operacao.versao,
          acao: 'cancelar',
          confirmado: true,
        },
        'teste',
      );
      throw new Error('ENVIO_EM_ANDAMENTO');
    });
    await c.executor.processar('loja-a');
    expect((await c.gerencia.consultar('loja-a')).campanhas[0]).toMatchObject({
      estado: 'cancelada',
      pendentes: 0,
      cancelados: 2,
    });
  });
  it('teste também respeita bloqueio de telefone fora do cadastro Consumer', async () => {
    const c = cenarioCampanhas();
    const g = new GerenciarCampanhas({
      ...c.d,
      bloqueioTelefone: () => Promise.resolve('Opt-out externo'),
    });
    const previa = await g.preparar('loja-a', entradaCampanhaTeste);
    await expect(g.testar('loja-a', previa)).rejects.toThrow('telefone de teste');
    expect(c.enviar).not.toHaveBeenCalled();
  });
  it('uma recusa chegada durante a resolução do destinatário ainda impede o envio', async () => {
    const c = await campanhaIniciada();
    const rede = vi.fn();
    c.enviar.mockImplementationOnce(async (_saida, verificar) => {
      c.bloquear();
      if (!(await verificar())) throw new Error('MENSAGEM_INVALIDA');
      rede();
      return {};
    });
    await c.executor.processar('loja-a');
    expect(rede).not.toHaveBeenCalled();
    expect((await c.gerencia.consultar('loja-a')).campanhas[0]?.bloqueados).toBe(1);
  });
  it('falha de persistência depois do aceite deixa a intenção em revisão sem reclassificar como falha', async () => {
    const c = await campanhaIniciada();
    const salvar = c.repositorio.salvar.bind(c.repositorio);
    vi.spyOn(c.repositorio, 'salvar').mockImplementation((campanha, ref) => {
      if (campanha.itens.some((i) => i.estado === 'aceito')) throw new Error('Disco indisponível');
      salvar(campanha, ref);
    });
    await expect(c.executor.processar('loja-a')).rejects.toThrow('Disco indisponível');
    expect(c.repositorio.obter('loja-a', c.iniciada.id).itens[0]?.estado).toBe('enviando');
    expect(c.enviar).toHaveBeenCalledTimes(1);
  });
  it('prepara sem enviar, exige teste e consome sua autorização ao iniciar', async () => {
    const c = cenarioCampanhas();
    const g = new GerenciarCampanhas(c.d);
    const previa = await g.preparar('loja-a', entradaCampanhaTeste);
    expect(c.enviar).not.toHaveBeenCalled();
    await expect(g.comandar('loja-a', comando(previa, 'iniciar'), 'teste')).rejects.toThrow();
    const testada = await g.testar('loja-a', previa);
    expect(c.enviar).toHaveBeenCalledTimes(1);
    expect(c.enviar.mock.calls[0]?.[0]).toMatchObject({ contatoId: '5511999999903' });
    expect(testada.previa).toContain('SAIR');
    const iniciada = await g.comandar('loja-a', comando(testada, 'iniciar'), 'teste');
    await expect(g.comandar('loja-a', comando(iniciada, 'iniciar'), 'teste')).rejects.toThrow();
    expect(c.repositorio.obter('loja-a', iniciada.id).operacao.autorizacaoTeste).toBeUndefined();
  });
  it.each(['mensagem', 'intervaloSegundos', 'telefoneTeste', 'clienteIds'] as const)(
    'nova alteração de %s exige novo teste',
    async (campo) => {
      const c = cenarioCampanhas();
      const g = new GerenciarCampanhas(c.d);
      const previa = await g.preparar('loja-a', entradaCampanhaTeste);
      await g.testar('loja-a', previa);
      const alteracoes = {
        mensagem: 'Outra mensagem',
        intervaloSegundos: 2,
        telefoneTeste: '11999999904',
        clienteIds: [1],
      };
      const nova = await g.preparar('loja-a', {
        ...entradaCampanhaTeste,
        [campo]: alteracoes[campo],
      });
      expect(nova.testeEstado).toBe('pendente');
      await expect(g.comandar('loja-a', comando(nova, 'iniciar'), 'teste')).rejects.toThrow();
    },
  );
  it('recusa fonte vencida, supressão, telefone inválido e placeholder financeiro', async () => {
    const c = cenarioCampanhas();
    const g = new GerenciarCampanhas(c.d);
    await expect(
      g.preparar('loja-a', { ...entradaCampanhaTeste, mensagem: '{{saldo_devedor}}' }),
    ).rejects.toThrow('somente');
    await expect(
      g.preparar('loja-a', { ...entradaCampanhaTeste, telefoneTeste: '123' }),
    ).rejects.toThrow('celular');
    c.bloquear();
    await expect(g.preparar('loja-a', entradaCampanhaTeste)).rejects.toThrow('indisponíveis');
    c.mudarFonte({ vigente: false });
    await expect(g.preparar('loja-a', entradaCampanhaTeste)).rejects.toThrow('fonte');
  });
  it('revalida snapshot e expiração exata antes de iniciar', async () => {
    const c = cenarioCampanhas();
    const g = new GerenciarCampanhas(c.d);
    const testada = await g.testar('loja-a', await g.preparar('loja-a', entradaCampanhaTeste));
    c.mudarFonte({ checksum: 'b'.repeat(64) });
    await expect(g.comandar('loja-a', comando(testada, 'iniciar'), 'teste')).rejects.toThrow(
      'fonte',
    );
    c.mudarFonte({ checksum: 'a'.repeat(64) });
    c.avancar(3600_000);
    await expect(g.comandar('loja-a', comando(testada, 'iniciar'), 'teste')).rejects.toThrow(
      'expirou',
    );
  });
  it('não repete teste de resultado indeterminado', async () => {
    const c = cenarioCampanhas();
    const g = new GerenciarCampanhas(c.d);
    c.enviar.mockRejectedValueOnce(new Error('RESULTADO_INDETERMINADO'));
    const testada = await g.testar('loja-a', await g.preparar('loja-a', entradaCampanhaTeste));
    expect(testada.testeEstado).toBe('indeterminado');
    await expect(g.testar('loja-a', testada)).rejects.toThrow();
    expect(c.enviar).toHaveBeenCalledTimes(1);
  });
  it('envia uma intenção por vez e respeita intervalo sem repetir aceites', async () => {
    const c = await campanhaIniciada();
    await c.executor.processar('loja-a');
    await c.executor.processar('loja-a');
    expect(c.enviar).toHaveBeenCalledTimes(1);
    c.avancar();
    await c.executor.processar('loja-a');
    c.avancar();
    await c.executor.processar('loja-a');
    const resultado = (await c.gerencia.consultar('loja-a')).campanhas[0];
    expect(resultado).toMatchObject({ estado: 'concluida', aceitos: 2, pendentes: 0 });
    expect(c.enviar.mock.calls.map(([s]) => s.contatoId)).toEqual([
      '5511999999901',
      '5511999999902',
    ]);
  });
  it('opt-out posterior à seleção bloqueia destinatários antes da rede', async () => {
    const c = await campanhaIniciada();
    c.bloquear();
    await c.executor.processar('loja-a');
    c.avancar();
    await c.executor.processar('loja-a');
    expect(c.enviar).not.toHaveBeenCalled();
    expect((await c.gerencia.consultar('loja-a')).campanhas[0]?.bloqueados).toBe(2);
  });
  it.each(['fonte', 'sessao', 'prazo'])('pausa a fila quando %s muda', async (tipo) => {
    const c = await campanhaIniciada();
    if (tipo === 'fonte') c.mudarFonte({ checksum: 'b'.repeat(64) });
    if (tipo === 'sessao') c.mudarSessao('outra-sessao');
    if (tipo === 'prazo') c.avancar(3600_000);
    await c.executor.processar('loja-a');
    expect(c.enviar).not.toHaveBeenCalled();
    expect((await c.gerencia.consultar('loja-a')).campanhas[0]?.estado).toBe('pausada');
  });
  it('pausa e cancelamento duráveis impedem os próximos envios', async () => {
    const c = await campanhaIniciada();
    let atual = await c.gerencia.comandar('loja-a', comando(c.iniciada, 'pausar'), 'teste');
    await c.executor.processar('loja-a');
    expect(c.enviar).not.toHaveBeenCalled();
    atual = await c.gerencia.comandar('loja-a', comando(atual, 'retomar'), 'teste');
    await c.gerencia.comandar('loja-a', comando(atual, 'cancelar'), 'teste');
    c.avancar();
    await c.executor.processar('loja-a');
    expect(c.enviar).not.toHaveBeenCalled();
    expect((await c.gerencia.consultar('loja-a')).campanhas[0]?.cancelados).toBe(2);
  });
  it('resultado indeterminado fica isolado e não retorna aos pendentes', async () => {
    const c = await campanhaIniciada();
    c.enviar.mockRejectedValueOnce(new Error('RESULTADO_INDETERMINADO'));
    await c.executor.processar('loja-a');
    c.avancar();
    await c.executor.processar('loja-a');
    expect(c.enviar).toHaveBeenCalledTimes(1);
    expect((await c.gerencia.consultar('loja-a')).campanhas[0]).toMatchObject({
      estado: 'pausada',
      indeterminados: 1,
      pendentes: 1,
    });
  });
  it('atualização de revisão impede iniciar em outra loja ou repetir comando antigo', async () => {
    const c = await campanhaIniciada();
    await expect(
      c.gerencia.comandar('loja-b', comando(c.iniciada, 'cancelar'), 'teste'),
    ).rejects.toThrow();
    await c.gerencia.comandar('loja-a', comando(c.iniciada, 'pausar'), 'teste');
    await expect(
      c.gerencia.comandar('loja-a', comando(c.iniciada, 'cancelar'), 'teste'),
    ).rejects.toThrow('mudou');
  });
});
