import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  CicloConexaoSqlite,
  reverterTransacaoSqlite,
} from '@infrastructure/persistencia/ciclo-conexao-sqlite';

let banco: DatabaseSync;
beforeEach(() => {
  banco = new DatabaseSync(':memory:');
});
afterEach(() => {
  if (banco.isOpen) banco.close();
});

function sinal() {
  let resolver: () => void = () => undefined;
  const promessa = new Promise<void>((resolve) => {
    resolver = resolve;
  });
  return { promessa, resolver };
}

it.each(['inicio', 'fim', 'nao_finito'])(
  'falha do relógio em %s não altera commit nem impede drenagem',
  async (cenario) => {
    let chamadas = 0;
    const ciclo = new CicloConexaoSqlite(banco, () => {
      chamadas += 1;
      if ((cenario === 'inicio' && chamadas <= 2) || (cenario === 'fim' && chamadas === 3))
        throw new Error('Detalhe privado do relógio.');
      return cenario === 'nao_finito' ? NaN : chamadas;
    });
    const gravar = vi.fn(() => {
      banco.exec('BEGIN IMMEDIATE');
      banco.exec('CREATE TABLE sinal_teste (valor INTEGER)');
      banco.exec('INSERT INTO sinal_teste VALUES (1)');
      banco.exec('COMMIT');
      return Promise.resolve('confirmado');
    });
    await expect(ciclo.executar(gravar)).resolves.toBe('confirmado');
    expect(gravar).toHaveBeenCalledOnce();
    expect(banco.prepare('SELECT valor FROM sinal_teste').get()?.['valor']).toBe(1);
    expect(ciclo.estadoOperacoes().falhasRelogio).toBeGreaterThan(0);
    expect(ciclo.estadoOperacoes().falhas).toBe(0);
    await ciclo.encerrar();
    expect(ciclo.estadoOperacoes()).toMatchObject({ ativa: false, encerrada: true });
  },
);

it('fecha admissão e drena operações aceitas antes do fechamento idempotente', async () => {
  const ciclo = new CicloConexaoSqlite(banco);
  const inicio = sinal();
  const liberar = sinal();
  const ordem: number[] = [];
  const primeira = ciclo.executar(async () => {
    inicio.resolver();
    await liberar.promessa;
    ordem.push(1);
  });
  await inicio.promessa;
  const segunda = ciclo.executar(() => {
    ordem.push(2);
    return Promise.resolve();
  });
  expect(() => {
    ciclo.fechar();
  }).toThrow('Aguarde encerrar()');
  expect(banco.isOpen).toBe(true);
  const fecharBanco = vi.spyOn(banco, 'close');
  const fim = ciclo.encerrar();
  expect(ciclo.encerrar()).toBe(fim);
  expect(ciclo.estadoOperacoes()).toMatchObject({ ativa: true, pendentes: 1, encerrando: true });
  await expect(ciclo.executar(() => Promise.resolve())).rejects.toThrow('encerrando');
  expect(fecharBanco).not.toHaveBeenCalled();
  liberar.resolver();
  await Promise.all([primeira, segunda, fim]);
  expect(ordem).toEqual([1, 2]);
  expect(fecharBanco).toHaveBeenCalledOnce();
  ciclo.fechar();
  expect(fecharBanco).toHaveBeenCalledOnce();
  expect(ciclo.estadoOperacoes()).toMatchObject({
    ativa: false,
    pendentes: 0,
    encerrada: true,
    aceitas: 2,
    concluidas: 2,
    recusadas: 1,
  });
});

it('conta ativa e pendentes no limite sem descartar nem reordenar operações aceitas', async () => {
  const ciclo = new CicloConexaoSqlite(banco, () => 0, 2);
  const inicio = sinal();
  const liberar = sinal();
  const primeira = ciclo.executar(async () => {
    inicio.resolver();
    await liberar.promessa;
    return 1;
  });
  await inicio.promessa;
  const segunda = ciclo.executar(() => Promise.resolve(2));
  const recusada = vi.fn(() => Promise.resolve(3));
  await expect(ciclo.executar(recusada)).rejects.toThrow('limite de operações');
  expect(recusada).not.toHaveBeenCalled();
  expect(ciclo.estadoOperacoes()).toMatchObject({
    limiteOperacoes: 2,
    ativa: true,
    pendentes: 1,
    recusadas: 1,
  });
  liberar.resolver();
  await expect(Promise.all([primeira, segunda])).resolves.toEqual([1, 2]);
  await ciclo.encerrar();
});

it.each([0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
  'recusa limite de admissão inválido %s',
  (limite) => {
    expect(() => new CicloConexaoSqlite(banco, () => 0, limite)).toThrow('inteiro positivo');
  },
);

it('mede espera e execução com relógio injetado sem manter histórico de entradas', async () => {
  let agora = 5;
  const ciclo = new CicloConexaoSqlite(banco, () => agora);
  const inicio = sinal();
  const liberar = sinal();
  const primeira = ciclo.executar(async () => {
    agora = 20;
    inicio.resolver();
    await liberar.promessa;
  });
  agora = 10;
  await inicio.promessa;
  const segunda = ciclo.executar(() => {
    agora = 40;
    return Promise.resolve();
  });
  agora = 30;
  liberar.resolver();
  await Promise.all([primeira, segunda]);
  expect(ciclo.estadoOperacoes()).toEqual({
    limiteOperacoes: 256,
    reservaProtegida: 16,
    protecaoInterrompida: false,
    aceitasProtegidas: 0,
    recusadasProtegidas: 0,
    falhasProtecao: 0,
    pendentes: 0,
    ativa: false,
    encerrando: false,
    encerrada: false,
    comprometida: false,
    aceitas: 2,
    concluidas: 2,
    falhas: 0,
    falhasRelogio: 0,
    recusadas: 0,
    esperaTotalMs: 15,
    execucaoTotalMs: 30,
    maiorEsperaMs: 10,
    maiorExecucaoMs: 20,
  });
  await ciclo.encerrar();
});

it('rollback automático prévio não compromete uma conexão que já está fora da transação', async () => {
  const ciclo = new CicloConexaoSqlite(banco);
  await ciclo.executar(() => {
    banco.exec('BEGIN IMMEDIATE');
    banco.exec('ROLLBACK');
    reverterTransacaoSqlite(banco);
    return Promise.resolve();
  });
  expect(ciclo.estadoOperacoes().comprometida).toBe(false);
  await expect(ciclo.executar(() => Promise.resolve('seguinte'))).resolves.toBe('seguinte');
  await ciclo.encerrar();
});

it.each(['erro', 'sem_reverter'])(
  'recusa recuperação de rollback %s e bloqueia a operação já enfileirada',
  async (falha) => {
    const ciclo = new CicloConexaoSqlite(banco);
    const executarSql = banco.exec.bind(banco);
    vi.spyOn(banco, 'exec').mockImplementation((sql) => {
      if (sql === 'ROLLBACK') {
        if (falha === 'erro') throw new Error('Detalhe privado da falha.');
      } else executarSql(sql);
    });
    const primeira = ciclo.executar(() => {
      banco.exec('BEGIN IMMEDIATE');
      reverterTransacaoSqlite(banco);
      return Promise.resolve();
    });
    const negada = expect(primeira).rejects.toThrow('precisa ser reaberta');
    const executarPosterior = vi.fn(() => Promise.resolve());
    const posterior = ciclo.executar(executarPosterior);
    await negada;
    await expect(posterior).rejects.toThrow('precisa ser reaberta');
    expect(executarPosterior).not.toHaveBeenCalled();
    expect(ciclo.estadoOperacoes()).toMatchObject({ comprometida: true, falhas: 2 });
    await ciclo.encerrar();
  },
);

it('retorno com transação ainda aberta bloqueia reuso até fechar e reabrir', async () => {
  const ciclo = new CicloConexaoSqlite(banco);
  await expect(
    ciclo.executar(() => {
      banco.exec('BEGIN IMMEDIATE');
      return Promise.resolve();
    }),
  ).rejects.toThrow('precisa ser reaberta');
  expect(ciclo.estadoOperacoes().comprometida).toBe(true);
  await ciclo.encerrar();
});
