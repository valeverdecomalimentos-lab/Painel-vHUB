import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PerfilClienteConsumer } from '@contracts/operacoes-integracoes';
import type { SolicitacaoFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { responderConsultaFinanceiraCliente } from '@application/atendimento/consultar-financeiro-cliente';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { criarConsultaFinanceiraWhatsapp } from './criar-consulta-financeira-whatsapp';

const TELEFONE = '5511999999999';
const CONTATO = '987654321@lid';
let diretorio: string;
let caminho: string;
let banco: PersistenciaAtendimentoSqlite;
let agora: number;
let sessao: string;
let sequencia: number;
let perfil: PerfilClienteConsumer;

const consultar = vi.fn((solicitacao: SolicitacaoFinanceiraAtendimento) =>
  Promise.resolve(
    responderConsultaFinanceiraCliente(
      solicitacao,
      solicitacao.contatoId === TELEFONE ? perfil : undefined,
      agora,
    ),
  ),
);
const financeira = criarConsultaFinanceiraWhatsapp({
  sessao: () => ({ lojaId: 'loja', adapter }),
  consultar,
  registrarFalha: () => undefined,
});
const adapter = {
  obterIdentificadorSessao: () => sessao,
  obterTelefoneVerificado: (contato: string) =>
    Promise.resolve(contato === CONTATO ? TELEFONE : null),
};

beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-compras-duravel-'));
  caminho = join(diretorio, 'atendimento.sqlite');
  agora = Date.now();
  sessao = 'sessao:1';
  sequencia = 0;
  consultar.mockClear();
  perfil = {
    cliente: {
      id: 7,
      nome: 'Cliente sintético',
      ativo: true,
      celular: TELEFONE,
      whatsappId: null,
      saldoAtualContaCorrente: 50,
    },
    snapshot: {
      id: 1,
      backupEm: new Date(agora).toISOString(),
      checksumAbreviado: 'sintetico',
      extraidoEm: new Date(agora).toISOString(),
      importadoEm: new Date(agora).toISOString(),
    },
    movimentacoesConta: [],
    compras: Array.from({ length: 12 }, (_, i) => ({
      id: 120 - i,
      fechadoEm: new Date(agora - i * 86400000).toISOString(),
      valorTotal: 10,
      itens: [
        {
          nomeProduto: `Item da compra ${String(120 - i)}`,
          produtoId: 11,
          quantidade: 2,
          valorUnitario: 6,
          valorTotal: 10,
        },
      ],
    })),
  };
  banco = new PersistenciaAtendimentoSqlite(caminho, [
    { lojaId: 'loja', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
  ]);
});
afterEach(async () => {
  banco.fechar();
  await rm(diretorio, { recursive: true, force: true });
});

async function receber(texto: string, contato = CONTATO) {
  agora += 1000;
  const correlacao = `entrada-${String(++sequencia)}`;
  const resultado = await criarRecebedorMensagemAtendimento(
    banco,
    financeira,
    () => agora,
  ).executar({
    versao: 1,
    lojaId: 'loja',
    canal: 'whatsapp_web',
    contatoId: contato,
    correlacao,
    recebidaEmMs: agora,
    direcao: 'recebida',
    conteudo: { tipo: 'texto', texto },
  });
  const saida = await banco.reservarMensagem('loja', correlacao);
  if (saida) await banco.concluirMensagem(saida.idempotencia, { estado: 'enviada' });
  return { resultado, texto: saida?.conteudo.tipo === 'texto' ? saida.conteudo.texto : '' };
}

describe('lista de compras própria e seleção durável', () => {
  it.each([1, 3, 4, 5, 10])(
    'posição %s abre o ticket apresentado, sem virar uma opção do menu',
    async (posicao) => {
      const lista = await receber('ÚLTIMAS 10 COMPRAS');
      expect(lista.texto.match(/Ticket nº/g)).toHaveLength(10);
      expect(lista.texto).not.toMatch(/R\$|Item da compra/);
      const detalhe = await receber(String(posicao));
      expect(detalhe.resultado).toMatchObject({ ok: true });
      expect(detalhe.texto).toContain(`Compra nº ${String(121 - posicao)}`);
      expect(detalhe.texto).toContain(`Item da compra ${String(121 - posicao)}`);
      expect(detalhe.texto).toMatch(/Total da compra: R\$\s*10,00/);
      expect(consultar.mock.lastCall?.[0]).toMatchObject({
        contatoId: TELEFONE,
        posicaoCompra: posicao,
      });
    },
  );
  it('preserva a lista ao reabrir e permite selecionar outra compra depois do detalhe', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    banco.fechar();
    banco = new PersistenciaAtendimentoSqlite(caminho);
    expect((await receber('3')).texto).toContain('Compra nº 118');
    expect((await receber('10')).texto).toContain('Compra nº 111');
  });
  it('MENU elimina a seleção e números sem lista não consultam financeiro', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    await receber('MENU');
    expect(await banco.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
      ok: true,
      value: { estado: 'menu_apresentado' },
    });
    await receber('1');
    expect(consultar).toHaveBeenCalledTimes(1);
  });
  it('não compartilha lista com outro contato nem aceita escolha após expirar a conversa', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    expect((await receber('3', 'outro@lid')).texto).not.toContain('Item da compra');
    agora += 12 * 3600000;
    expect((await receber('3')).texto).not.toContain('Item da compra');
    expect(consultar).toHaveBeenCalledTimes(1);
  });
  it('troca de snapshot pede nova lista sem resolver o índice contra compras novas', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    perfil = { ...perfil, snapshot: { ...perfil.snapshot, id: 2 } };
    const resposta = await receber('3');
    expect(resposta.texto).toContain('lista precisa ser atualizada');
    expect(resposta.texto).not.toContain('Item da compra');
    expect((await receber('3')).texto).not.toContain('Item da compra');
    expect(consultar).toHaveBeenCalledTimes(2);
  });
  it('reconexão recusa a lista da sessão anterior antes de ler valores', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    sessao = 'sessao:2';
    expect((await receber('3')).texto).not.toContain('Item da compra');
    expect(consultar).toHaveBeenCalledTimes(1);
  });
  it('revê a validade do backup ao escolher, mesmo com lista persistida', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    agora += 49 * 3600000;
    await banco.executar(async (t) => {
      const conversa = await t.obterConversa('loja', CONTATO);
      await t.salvarConversa('loja', CONTATO, { ...conversa!, ultimaInteracaoEmMs: agora });
    });
    const resposta = await receber('3');
    expect(resposta.texto).not.toContain('Item da compra');
    expect(resposta.texto).not.toContain('R$');
  });
  it('intervenção humana invalida a lista pela geração, inclusive após expirar a pausa', async () => {
    await receber('ÚLTIMAS 10 COMPRAS');
    const relogio = vi.spyOn(Date, 'now').mockImplementation(() => agora);
    try {
      await banco.registrarMensagemHumana({
        lojaId: 'loja',
        contatoId: CONTATO,
        correlacao: 'humana-1',
        observadaEmMs: agora,
      });
      const leitura = await banco.executar((t) => t.obterConversa('loja', CONTATO));
      expect(leitura.ok ? leitura.value?.listaCompras : 'falha').toBeUndefined();
      expect((await receber('3')).resultado).toMatchObject({
        ok: true,
        value: 'ignorado_automacao',
      });
      agora += 10 * 60 * 1000 + 1;
      expect((await receber('3')).texto).not.toContain('Item da compra');
      expect(consultar).toHaveBeenCalledTimes(1);
    } finally {
      relogio.mockRestore();
    }
  });
  it('falha após inserir a lista reverte conversa, evento e outbox já gravados', async () => {
    const controle = new DatabaseSync(caminho);
    try {
      controle.exec(
        "CREATE TRIGGER impedir_lista AFTER INSERT ON listas_compras_atendimento BEGIN SELECT RAISE(ABORT,'Falha sintetica'); END",
      );
      expect((await receber('ÚLTIMAS 10 COMPRAS')).resultado).toMatchObject({ ok: false });
      expect(await banco.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
        ok: true,
        value: undefined,
      });
      expect(
        controle.prepare('SELECT COUNT(*) AS total FROM listas_compras_atendimento').get(),
      ).toMatchObject({ total: 0 });
      expect(
        controle.prepare('SELECT COUNT(*) AS total FROM eventos_atendimento').get(),
      ).toMatchObject({ total: 0 });
      expect(
        controle.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get(),
      ).toMatchObject({ total: 0 });
    } finally {
      controle.close();
    }
  });
});
