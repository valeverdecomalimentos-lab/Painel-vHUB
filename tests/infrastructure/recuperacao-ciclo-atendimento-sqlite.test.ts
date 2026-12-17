import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';

let diretorio = '';
let persistencia: PersistenciaAtendimentoSqlite;
beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-recuperacao-'));
  persistencia = new PersistenciaAtendimentoSqlite(join(diretorio, 'atendimento.sqlite'));
  await persistencia.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    modelo: 'gemini-sintetico',
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  persistencia.fechar();
  await rm(diretorio, { recursive: true, force: true });
});

function executarAdapter(nome: string): Promise<unknown> {
  const referencia = {
    contatoId: '5511999999999',
    ultimaInteracaoEmMs: 1,
    confirmado: true,
  } as const;
  if (nome === 'perfil') return persistencia.salvarPerfilLoja('loja', criarPerfilLoja('Nova loja'));
  if (nome === 'humana')
    return persistencia.registrarMensagemHumana({
      lojaId: 'loja',
      contatoId: referencia.contatoId,
      correlacao: 'humana',
      observadaEmMs: 1,
    });
  if (nome === 'conversa') return persistencia.retomarConversa('loja', referencia);
  if (nome === 'continuidade') return persistencia.assumirConversa('loja', referencia);
  if (nome === 'pedidos')
    return persistencia.revisarPedido('loja', {
      id: 'inexistente',
      revisao: 0,
      acao: 'aprovar',
    });
  if (nome === 'ia') return persistencia.reservarTesteIaPedido('loja', 'teste-sintetico');
  return persistencia.producao.concluirImpressaoPedido(
    {
      token: 'inexistente',
      lojaId: 'loja',
      pedidoId: 'pedido',
    },
    'cancelada',
  );
}

it.each(['commit', 'rollback'])(
  'encerramento drena %s e operações aceitas, rejeita novas e invalida o contexto',
  async (resultado) => {
    let liberar: () => void = () => undefined;
    let avisarInicio: () => void = () => undefined;
    const iniciada = new Promise<void>((resolve) => {
      avisarInicio = resolve;
    });
    const bloqueio = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let escreverTarde: () => Promise<unknown> = () => Promise.resolve();
    const primeira = persistencia.executar(async (transacao) => {
      escreverTarde = transacao.enfileirarProcessamento.bind(transacao, {
        lojaId: 'loja',
        contatoId: 'contato',
        correlacao: 'tardia',
        motivo: 'classificar_intencao',
        criadoEmMs: Date.now(),
      });
      avisarInicio();
      await bloqueio;
      await transacao.enfileirarMensagem({
        versao: 1,
        lojaId: 'loja',
        contatoId: '5511999999999',
        correlacaoOrigem: 'recebida',
        idempotencia: 'saida-aceita',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: Date.now(),
        conteudo: { tipo: 'texto', texto: 'Resposta sintética.' },
      });
      if (resultado === 'rollback') throw new Error('Reversão sintética.');
      return 'concluida';
    });
    await iniciada;
    const segunda = persistencia.salvarConfiguracao('loja', { menu: { nomeLoja: 'Após a fila' } });
    expect(() => {
      persistencia.fechar();
    }).toThrow('Aguarde encerrar()');
    const fim = persistencia.encerrar();
    expect(persistencia.encerrar()).toBe(fim);
    let encerrou = false;
    const observarFim = fim.then(() => {
      encerrou = true;
    });
    const naoExecutar = vi.fn(() => Promise.resolve());
    try {
      await expect(persistencia.executar(naoExecutar)).resolves.toMatchObject({ ok: false });
      await expect(persistencia.obterPerfilLoja('loja')).rejects.toThrow('encerrando');
      expect(naoExecutar).not.toHaveBeenCalled();
      expect(encerrou).toBe(false);
      expect(persistencia.estadoOperacoes()).toMatchObject({
        ativa: true,
        pendentes: 1,
        encerrando: true,
        encerrada: false,
      });
    } finally {
      liberar();
      await segunda;
      await observarFim;
    }
    expect((await primeira).ok).toBe(resultado === 'commit');
    expect(escreverTarde).toThrow('O contexto de atendimento já foi encerrado.');
    expect(persistencia.estadoOperacoes()).toMatchObject({
      encerrada: true,
      ativa: false,
      pendentes: 0,
    });
    const reaberta = new PersistenciaAtendimentoSqlite(join(diretorio, 'atendimento.sqlite'));
    try {
      await expect(reaberta.executar((t) => t.obterConfiguracao('loja'))).resolves.toEqual({
        ok: true,
        value: { menu: { nomeLoja: 'Após a fila' } },
      });
      await expect(reaberta.reservarMensagem('loja', 'recebida')).resolves.toBeUndefined();
    } finally {
      await reaberta.encerrar();
    }
  },
);

it.each(['perfil', 'humana', 'conversa', 'continuidade', 'pedidos', 'ia', 'producao'])(
  'falha de rollback no adapter %s bloqueia a conexão compartilhada e a fila já aceita',
  async (nome) => {
    const executarSql = Object.getOwnPropertyDescriptor(DatabaseSync.prototype, 'exec')
      ?.value as DatabaseSync['exec'];
    vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (this: DatabaseSync, sql) {
      if (sql === 'COMMIT' || sql === 'ROLLBACK') throw new Error('Falha sintética privada.');
      executarSql.call(this, sql);
    });
    const escritaPosterior = vi.fn(() => Promise.resolve('não executar'));
    const primeira = executarAdapter(nome);
    const rejeicao = expect(primeira).rejects.toThrow();
    const posterior = persistencia.executar(escritaPosterior);
    await rejeicao;
    await expect(posterior).resolves.toMatchObject({
      ok: false,
      error: { codigo: 'TRANSACAO_ATENDIMENTO_FALHOU', recuperavel: false },
    });
    expect(escritaPosterior).not.toHaveBeenCalled();
    await expect(persistencia.listarConversasSuspensas('loja')).rejects.toThrow(
      'A conexão local precisa ser reaberta após falha de reversão.',
    );
  },
);
