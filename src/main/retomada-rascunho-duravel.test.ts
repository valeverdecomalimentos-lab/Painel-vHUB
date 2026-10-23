import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import type { EventoMensagemRecebida } from '@contracts/index';
import {
  criarPedidoAssistido,
  type EtapaPedido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';

const INICIO = new Date('2026-10-13T10:00:00Z').getTime();
const CONTATO = '5511999999999';
const prato = {
  id: 'peixe',
  nome: 'Peixe Frito',
  publicado: true,
  acompanhamentos: ['Arroz'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata', 'Aipim'],
  opcoesSalada: ['Verde', 'Mista'],
};
const ETAPAS: readonly EtapaPedido[] = [
  'setor',
  'lista_hortifruti',
  'prato',
  'quantidade',
  'formato',
  'guarnicao',
  'salada',
  'observacao_item',
  'mais_itens',
  'modalidade',
  'endereco',
  'pagamento',
  'observacao_pedido',
  'confirmacao',
];
let pasta: string;
let atual: PersistenciaAtendimentoSqlite;
let banco: DatabaseSync;
let contador: number;
const assistente = vi.fn(() => Promise.resolve(undefined));
const consultarEndereco = vi.fn(() => Promise.resolve(undefined));
const consultarCatalogo = vi.fn(() => Promise.resolve(undefined));
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(INICIO);
  vi.clearAllMocks();
  contador = 0;
  pasta = await mkdtemp(join(tmpdir(), 'vhub-retomada-rascunho-'));
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Sintética' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(INICIO),
          opcoesPedidos: '',
          pratos: [prato],
        },
      },
    },
  ]);
  banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
});
afterEach(async () => {
  banco.close();
  atual.fechar();
  vi.useRealTimers();
  await rm(pasta, { recursive: true, force: true });
});
function criarRascunho(etapa: EtapaPedido): PedidoAssistido {
  const base = criarPedidoAssistido('rascunho', dataOperacionalAtendimento(INICIO), INICIO);
  if (etapa === 'setor')
    return { ...base, etapa, setor: 'a_definir', observacoes: 'Embalagem separada' };
  if (etapa === 'lista_hortifruti')
    return {
      ...base,
      etapa,
      setor: 'hortifruti',
      listaHortifruti: 'Banana: 2 kg',
      observacoes: 'Embalagem separada',
    };
  return {
    ...base,
    etapa,
    setor: 'restaurante',
    modalidade: etapa === 'modalidade' ? null : etapa === 'endereco' ? 'entrega' : 'retirada',
    endereco: etapa === 'endereco' ? '' : 'Rua sintética',
    formaPagamento: 'pix',
    observacoes: 'Embalagem separada',
    itens: [
      {
        prato,
        quantidade: etapa === 'quantidade' ? null : 2,
        formato: ['quantidade', 'formato'].includes(etapa) ? null : 'QT',
        guarnicao: ['quantidade', 'formato', 'guarnicao'].includes(etapa) ? null : 'Batata',
        salada: ['quantidade', 'formato', 'guarnicao', 'salada'].includes(etapa) ? null : 'Verde',
        observacoes: 'Sem feijão',
      },
    ],
  };
}
async function semear(etapa: EtapaPedido, contato = CONTATO) {
  const p = criarRascunho(etapa);
  expect(
    (
      await atual.executar(async (t) => {
        await t.salvarPedido!('loja', contato, p);
        await t.salvarConversa('loja', contato, {
          estado: 'automatica',
          ultimaInteracaoEmMs: INICIO,
        });
      })
    ).ok,
  ).toBe(true);
  return p;
}
async function evento(texto: string, contatoId = CONTATO): Promise<EventoMensagemRecebida> {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId,
    correlacao: `m-${String(++contador)}`,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    observadaEmMs: Date.now(),
    sequenciaRecepcao: await atual.registrarChegada('loja', contatoId, Date.now()),
    conteudo: { tipo: 'texto', texto },
  };
}
async function receber(texto: string, contato = CONTATO) {
  const e = await evento(texto, contato);
  const resultado = await criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    assistente,
    consultarEndereco,
    consultarCatalogo,
  }).executar(e);
  expect(resultado.ok).toBe(true);
  const m = await atual.reservarMensagem('loja', e.correlacao);
  if (m) await atual.concluirMensagem(m.idempotencia, { estado: 'enviada' });
  return {
    resultado,
    evento: e,
    mensagem: m,
    texto: m?.conteudo.tipo === 'texto' ? m.conteudo.texto : '',
  };
}
async function pendencia() {
  return atual.executar((t) => t.obterRetomadaRascunho!('loja', CONTATO));
}
async function salvo() {
  return (await atual.obterPedido('loja', 'rascunho'))!.pedido;
}
function fecharAbrir(): Promise<void> {
  atual.fechar();
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  return Promise.resolve();
}

it.each(ETAPAS)(
  'abandono em %s: oi preserva, escolha sobrevive reinício e Continuar não avança/confirma',
  async (etapa) => {
    const antes = await semear(etapa);
    vi.setSystemTime(INICIO + 20 * 60 * 1000);
    const pergunta = await receber('oi');
    expect(pergunta.texto).toContain('*1 - Continuar pedido*');
    expect(await salvo()).toEqual(antes);
    expect(await pendencia()).toMatchObject({ value: { pedidoId: antes.id, revisao: 0 } });
    await fecharAbrir();
    vi.setSystemTime(Date.now() + 1000);
    const continuacao = await receber('1');
    expect(continuacao.texto).toContain('Vamos continuar');
    const depois = await salvo();
    expect({ ...depois, revisao: 0, atualizadoEmMs: INICIO }).toEqual(antes);
    expect(depois.estado).toBe('rascunho');
    expect(depois.etapa).toBe(etapa);
    expect(depois.revisao).toBe(1);
    expect(await pendencia()).toMatchObject({ value: undefined });
    expect(assistente).not.toHaveBeenCalled();
    expect(consultarEndereco).not.toHaveBeenCalled();
    expect(consultarCatalogo).not.toHaveBeenCalled();
    if (etapa === 'prato') expect(continuacao.texto).toContain('*1 - Peixe Frito*');
  },
);
it.each(ETAPAS)(
  'expiração em %s: número não confirma/cancela antes de escolher retomada',
  async (etapa) => {
    const antes = await semear(etapa);
    vi.setSystemTime(INICIO + 13 * 60 * 60 * 1000);
    const r = await receber('1');
    expect(r.texto).toContain('Como deseja seguir?');
    expect(await salvo()).toEqual(antes);
    const r2 = await receber('CONTINUAR');
    expect(r2.texto).toContain('Vamos continuar');
    expect((await salvo()).estado).toBe('rascunho');
    expect((await salvo()).etapa).toBe(etapa);
  },
);
it.each(['oi', 'Olá!'])('saudação %s não cancela no meio', async (texto) => {
  const antes = await semear('salada');
  vi.setSystemTime(INICIO + 1000);
  const r = await receber(texto);
  expect(r.texto).toContain('Continuar');
  expect(await salvo()).toEqual(antes);
});
it.each(['MENU', 'INÍCIO', 'voltar ao menu'])(
  'reinício explícito %s conserva comportamento autorizado',
  async (texto) => {
    await semear('salada');
    await receber('oi');
    const r = await receber(texto);
    expect(r.resultado).toMatchObject({ value: 'menu_enfileirado' });
    expect((await salvo()).estado).toBe('cancelado');
    expect(await pendencia()).toMatchObject({ value: undefined });
  },
);
it.each(['2', 'RECOMEÇAR'])(
  'recomeçar por %s cancela só rascunho escolhido e preserva histórico',
  async (texto) => {
    await semear('salada');
    await atual.executar(async (t) => {
      await t.salvarPedido!('loja', '5511888888888', { ...criarRascunho('salada'), id: 'outro' });
      await t.salvarConversa('loja', '5511888888888', {
        estado: 'automatica',
        ultimaInteracaoEmMs: INICIO,
      });
    });
    await receber('oi');
    const r = await receber(texto);
    expect(r.resultado).toMatchObject({ value: 'menu_enfileirado' });
    expect((await salvo()).estado).toBe('cancelado');
    expect(await atual.historicoPedido('loja', 'rascunho')).toHaveLength(2);
    expect((await atual.obterPedido('loja', 'outro'))?.pedido.estado).toBe('rascunho');
    expect(await pendencia()).toMatchObject({ value: undefined });
  },
);
it.each(['3', 'ATENDENTE'])('atendente por %s mantém escolhas sem confirmar', async (texto) => {
  const antes = await semear('confirmacao');
  await receber('oi');
  const r = await receber(texto);
  expect(r.resultado).toMatchObject({ value: 'handoff_enfileirado' });
  expect(await salvo()).toEqual(antes);
  expect(await atual.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
    value: { estado: 'aguardando_humano' },
  });
});
it.each(['9', 'CONFIRMAR', '1 2', 'não sei'])(
  'escolha inválida %s não é confirmação nem avanço',
  async (texto) => {
    const antes = await semear('confirmacao');
    await receber('oi');
    const r = await receber(texto);
    expect(r.texto).toContain('Como deseja seguir?');
    expect(await salvo()).toEqual(antes);
    expect(await pendencia()).toMatchObject({ value: { pedidoId: antes.id, revisao: 0 } });
  },
);
it.each(['vencido', 'mudado', 'removido'])(
  'Continuar com cardápio %s chama humano, não adapta/pré-confirma',
  async (modo) => {
    const antes = await semear('salada');
    await receber('oi');
    if (modo === 'vencido') vi.setSystemTime(INICIO + 86400000);
    else
      await atual.salvarConfiguracao('loja', {
        menu: { nomeLoja: 'Sintética' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(INICIO),
          opcoesPedidos: '',
          pratos: modo === 'removido' ? [] : [{ ...prato, opcoesSalada: ['Outra'] }],
        },
      });
    const r = await receber('1');
    expect(r.resultado).toMatchObject({ value: 'handoff_enfileirado' });
    expect(r.texto).toContain('mudou ou venceu');
    expect(await salvo()).toEqual(antes);
  },
);
it('silêncio não aprova; confirmação nova segue à revisão sem liberação manual implícita', async () => {
  await semear('confirmacao');
  await receber('oi');
  await receber('1');
  vi.setSystemTime(Date.now() + 60 * 60 * 1000);
  expect((await salvo()).estado).toBe('rascunho');
  expect((await salvo()).liberadoManualmente).toBeUndefined();
  const r = await receber('CONFIRMAR');
  expect(r.texto).toContain('Recebi sua confirmação');
  expect((await salvo()).estado).toBe('aguardando_revisao');
});
it('escolha em revisão antiga reapresenta opções, sem aplicar 1 à etapa alterada', async () => {
  await semear('salada');
  await receber('oi');
  const antes = await salvo();
  await atual.executar((t) =>
    t.salvarPedido!('loja', CONTATO, {
      ...antes,
      revisao: 1,
      observacoes: 'Nota alterada',
      atualizadoEmMs: Date.now(),
    }),
  );
  const r = await receber('1');
  expect(r.texto).toContain('Como deseja seguir?');
  expect((await salvo()).revisao).toBe(1);
  expect((await salvo()).itens[0]?.salada).toBeNull();
  expect(await pendencia()).toMatchObject({ value: { revisao: 1 } });
});
it('edição humana e MENU eliminam pendência sem deixar retomada atravessar humano', async () => {
  await semear('confirmacao');
  await receber('oi');
  const p = await salvo();
  await atual.editarPedido('loja', {
    id: p.id,
    revisao: p.revisao,
    motivo: 'Conferido com cliente',
    confirmado: true,
    alteracoes: {
      itens: p.itens,
      modalidade: 'retirada',
      endereco: '',
      formaPagamento: 'pix',
      observacoes: 'Nota humana',
      setor: 'restaurante',
    },
  });
  expect(await pendencia()).toMatchObject({ value: undefined });
  expect((await receber('1')).resultado).toMatchObject({ value: 'ignorado_automacao' });
  expect((await receber('MENU')).resultado).toMatchObject({ value: 'menu_enfileirado' });
  expect((await salvo()).estado).toBe('aguardando_revisao');
});
it.each(['sem_pendencia', 'pendente', 'vencido'])(
  'restrição em %s tem prioridade sobre retomada e guarda nota local',
  async (modo) => {
    await semear('salada');
    if (modo !== 'sem_pendencia') await receber('oi');
    if (modo === 'vencido') vi.setSystemTime(INICIO + 86400000);
    const r = await receber('continuar sem glúten, sou alérgico');
    expect(r.resultado).toMatchObject({ value: 'handoff_enfileirado' });
    expect((await salvo()).observacoes).toContain('alérgico');
    expect((await salvo()).itens[0]?.observacoes).toBe('Sem feijão');
    expect((await salvo()).estado).toBe('rascunho');
    expect(await pendencia()).toMatchObject({ value: undefined });
    expect(assistente).not.toHaveBeenCalled();
  },
);
it('confirmação com endereço Consumer não republica endereço antes de reconferir fonte/sessão', async () => {
  const p = {
    ...criarRascunho('confirmacao'),
    modalidade: 'entrega' as const,
    endereco: 'ENDERECO-PRIVADO',
    enderecoCadastrado: { validaAteEmMs: INICIO + 1000, sessaoCanalId: 'sessao-antiga' },
  };
  await atual.executar(async (t) => {
    await t.salvarPedido!('loja', CONTATO, p);
    await t.salvarConversa('loja', CONTATO, { estado: 'automatica', ultimaInteracaoEmMs: INICIO });
  });
  vi.setSystemTime(INICIO + 2000);
  await receber('oi');
  const r = await receber('1');
  expect(r.texto).not.toContain('ENDERECO-PRIVADO');
  expect(r.texto).toContain('RESUMO');
  expect(consultarEndereco).not.toHaveBeenCalled();
});
it('falha da outbox reverte escolha, conversa e metadado juntos', async () => {
  const antes = await semear('salada');
  banco.exec(
    "CREATE TRIGGER falha BEFORE INSERT ON outbox_atendimento BEGIN SELECT RAISE(ABORT,'Sintético'); END",
  );
  const e = await evento('oi');
  const r = await criarRecebedorMensagemAtendimento(atual).executar(e);
  expect(r.ok).toBe(false);
  expect(await salvo()).toEqual(antes);
  expect(await pendencia()).toMatchObject({ value: undefined });
  expect(banco.prepare('SELECT COUNT(*) n FROM eventos_atendimento').get()).toEqual({ n: 0 });
});
it('abandono no rascunho não cria espera humana nem novos disparos aos 5 minutos', async () => {
  await semear('salada');
  await receber('oi');
  const total = banco.prepare('SELECT COUNT(*) n FROM outbox_atendimento').get();
  vi.setSystemTime(INICIO + 300000);
  expect(await atual.continuidade.listarEsperas('loja', 'sessao-sintetica')).toEqual([]);
  vi.setSystemTime(INICIO + 600000);
  expect(await atual.continuidade.listarEsperas('loja', 'sessao-sintetica')).toEqual([]);
  expect(banco.prepare('SELECT COUNT(*) n FROM outbox_atendimento').get()).toEqual(total);
});
it('retomada não burla orçamento persistido de IA por chamada direta', async () => {
  await semear('salada');
  await receber('oi');
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
  });
  expect(
    await atual.reservarConsultaIaPedido({
      lojaId: 'loja',
      contatoId: CONTATO,
      pedidoId: 'rascunho',
      revisao: 0,
      correlacao: 'ia-direta',
      recebidaEmMs: Date.now(),
      mensagem: 'salada verde',
    }),
  ).toBe(false);
});
it('falha ao recomeçar reverte cancelamento e remoção da escolha junto com a saída', async () => {
  const antes = await semear('salada');
  await receber('oi');
  banco.exec(
    "CREATE TRIGGER falha BEFORE INSERT ON outbox_atendimento BEGIN SELECT RAISE(ABORT,'Sintético'); END",
  );
  const e = await evento('2');
  const r = await criarRecebedorMensagemAtendimento(atual).executar(e);
  expect(r.ok).toBe(false);
  expect(await salvo()).toEqual(antes);
  expect(await pendencia()).toMatchObject({ value: { pedidoId: antes.id, revisao: 0 } });
  expect(await atual.historicoPedido('loja', 'rascunho')).toHaveLength(1);
});
it('restrição extensa mantém nota anterior e marca espera protegida sem IA', async () => {
  await semear('salada');
  const p = await salvo();
  await atual.executar((t) =>
    t.salvarPedido!('loja', CONTATO, { ...p, revisao: 1, observacoes: 'X'.repeat(390) }),
  );
  await receber('oi');
  const r = await receber('Tenho alergia a lactose e glúten');
  expect(r.resultado).toMatchObject({ value: 'handoff_enfileirado' });
  expect((await salvo()).observacoes).toBe('X'.repeat(390));
  expect(
    banco.prepare('SELECT sensivel FROM esperas_atendimento WHERE contato_id=?').get(CONTATO),
  ).toEqual({ sensivel: 1 });
});
it('retenção de 30 dias remove rascunho e escolha, mas conserva preferências', async () => {
  await semear('salada');
  await receber('oi');
  banco
    .prepare('INSERT INTO preferencias_atendimento VALUES (?,?,?,?)')
    .run('loja', CONTATO, 'todas_proativas', INICIO);
  vi.setSystemTime(INICIO + 31 * 86400000);
  await fecharAbrir();
  expect(await atual.obterPedido('loja', 'rascunho')).toBeUndefined();
  expect(await pendencia()).toMatchObject({ value: undefined });
  expect(banco.prepare('SELECT COUNT(*) n FROM preferencias_atendimento').get()).toEqual({ n: 1 });
});
