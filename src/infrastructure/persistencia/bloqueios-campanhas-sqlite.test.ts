import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { obterBloqueiosCampanhas } from './bloqueios-campanhas-sqlite';
import { IdentidadesContatosSqlite } from './identidades-contatos-sqlite';
let banco: DatabaseSync;
beforeEach(() => {
  banco = new DatabaseSync(':memory:');
  banco.exec(`CREATE TABLE preferencias_atendimento (loja_id TEXT,contato_id TEXT,escopo TEXT);
    CREATE TABLE conversas_atendimento (loja_id TEXT,contato_id TEXT,estado TEXT);
    CREATE TABLE pausas_humanas_atendimento (loja_id TEXT,contato_id TEXT,ate_em_ms INTEGER);
    CREATE TABLE chegadas_atendimento (loja_id TEXT,contato_id TEXT,sequencia INTEGER);
    CREATE TABLE marcos_entradas_processadas (loja_id TEXT,contato_id TEXT,sequencia INTEGER);`);
  new IdentidadesContatosSqlite(banco).preparar();
});
afterEach(() => {
  banco.close();
});
describe('Preferências e chegadas antes das campanhas', () => {
  it('importado sem recusa inicia disponível, cobrança recusada não impede divulgação', () => {
    expect(obterBloqueiosCampanhas(banco, 'loja-a').size).toBe(0);
    banco
      .prepare('INSERT INTO preferencias_atendimento VALUES(?,?,?)')
      .run('loja-a', '5511999999901', 'cobranca_assistida');
    expect(obterBloqueiosCampanhas(banco, 'loja-a').size).toBe(0);
  });
  it('recusa por LID bloqueia o telefone vinculado e não outra loja', () => {
    new IdentidadesContatosSqlite(banco).salvar('loja-a', '901@lid', '5511999999901', Date.now());
    banco
      .prepare('INSERT INTO preferencias_atendimento VALUES(?,?,?)')
      .run('loja-a', '901@lid', 'divulgacao_promocional');
    expect(obterBloqueiosCampanhas(banco, 'loja-a').has('5511999999901')).toBe(true);
    expect(obterBloqueiosCampanhas(banco, 'loja-b').size).toBe(0);
  });
  it('entrada observada ainda não processada bloqueia antes mesmo de interpretar PARAR', () => {
    banco
      .prepare('INSERT INTO chegadas_atendimento VALUES(?,?,?)')
      .run('loja-a', '5511999999901', 2);
    banco
      .prepare('INSERT INTO marcos_entradas_processadas VALUES(?,?,?)')
      .run('loja-a', '5511999999901', 1);
    expect(obterBloqueiosCampanhas(banco, 'loja-a').has('5511999999901')).toBe(true);
    banco.prepare('UPDATE marcos_entradas_processadas SET sequencia=2').run();
    expect(obterBloqueiosCampanhas(banco, 'loja-a').size).toBe(0);
  });
  it('LID pendente sem vínculo ou opt-out sem identidade pausa a seleção por segurança', () => {
    banco.prepare('INSERT INTO chegadas_atendimento VALUES(?,?,?)').run('loja-a', '901@lid', 1);
    expect(obterBloqueiosCampanhas(banco, 'loja-a').has('*')).toBe(true);
    banco
      .prepare('INSERT INTO marcos_entradas_processadas VALUES(?,?,?)')
      .run('loja-a', '901@lid', 1);
    banco
      .prepare('INSERT INTO preferencias_atendimento VALUES(?,?,?)')
      .run('loja-a', '901@lid', 'todas_proativas');
    expect(obterBloqueiosCampanhas(banco, 'loja-a').has('*')).toBe(true);
    new IdentidadesContatosSqlite(banco).salvar('loja-a', '901@lid', '5511999999901', Date.now());
    expect(obterBloqueiosCampanhas(banco, 'loja-a').has('*')).toBe(false);
    expect(obterBloqueiosCampanhas(banco, 'loja-a').has('5511999999901')).toBe(true);
  });
  it('retém o vínculo mínimo necessário para continuar respeitando a recusa', () => {
    const identidades = new IdentidadesContatosSqlite(banco);
    identidades.salvar('loja-a', '901@lid', '5511999999901', 1);
    identidades.salvar('loja-a', '902@lid', '5511999999902', 1);
    banco
      .prepare('INSERT INTO preferencias_atendimento VALUES(?,?,?)')
      .run('loja-a', '901@lid', 'divulgacao_promocional');
    identidades.aplicarRetencao(1000);
    expect(identidades.obter('loja-a', '901@lid')).toBe('5511999999901');
    expect(identidades.obter('loja-a', '902@lid')).toBeNull();
  });
});
