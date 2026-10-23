import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { CiclosAtendimentoSqlite } from '@infrastructure/persistencia/ciclos-atendimento-sqlite';
import { IaPedidosSqlite } from '@infrastructure/persistencia/ia-pedidos-sqlite';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { criarContextoRespostaAtendimento } from '@application/atendimento/resposta-contextual-atendimento';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from '@contracts/index';
import type { RespostaIaAtendimento } from '@contracts/continuidade-atendimento';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import type { MensagemWhatsappRecebida } from '@infrastructure/whatsapp';
import { ContinuidadeWhatsapp } from './continuidade-whatsapp';
import { AtendimentoWhatsapp } from './atendimento-whatsapp';
import { criarPerfilLoja } from '@contracts/perfil-loja';

const INICIO = new Date('2026-10-12T13:00:00Z').getTime();
const CONTATO = '5511999999999';
const prato = {
  id: 'peixe',
  nome: 'Peixe Frito',
  publicado: true,
  acompanhamentos: ['Arroz'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata', 'Aipim'],
  opcoesSalada: ['Verde'],
};
let pasta: string;
let atual: PersistenciaAtendimentoSqlite;
let banco: DatabaseSync;
let contador: number;
const provedor = {
  responderAtendimento: vi.fn<() => Promise<RespostaIaAtendimento | undefined>>(),
};
const registrar = vi.fn();
let sessao: string;
const canal = {
  consultarStatus: () => ({ estado: 'pronto' }),
  obterIdentificadorSessao: () => sessao,
};
let worker: ContinuidadeWhatsapp;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(INICIO);
  vi.clearAllMocks();
  contador = 0;
  sessao = 'sessao-sintetica';
  provedor.responderAtendimento.mockResolvedValue({ acao: 'explicar_prato', numeroPrato: 1 });
  pasta = await mkdtemp(join(tmpdir(), 'vhub-continuidade-'));
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Sintética' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(INICIO),
          opcoesPedidos: '',
          somenteQuentinhas: false,
          pratos: [prato],
        },
      },
    },
  ]);
  banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
  });
  worker = new ContinuidadeWhatsapp(atual.continuidade, provedor, registrar);
});
afterEach(async () => {
  banco.close();
  atual.fechar();
  vi.useRealTimers();
  await rm(pasta, { recursive: true, force: true });
});
async function evento(texto: string, contatoId = CONTATO): Promise<EventoMensagemRecebida> {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId,
    correlacao: `c-${String(++contador)}`,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    observadaEmMs: Date.now(),
    sequenciaRecepcao: await atual.registrarChegada('loja', contatoId, Date.now()),
    conteudo: { tipo: 'texto', texto },
  };
}
async function estado(
  valor:
    | 'humana'
    | 'aguardando_humano'
    | 'aguardando_ferramenta'
    | 'encerrada'
    | 'automatica'
    | 'suprimida',
  contatoId = CONTATO,
) {
  expect(
    (
      await atual.executar((t) =>
        t.salvarConversa('loja', contatoId, { estado: valor, ultimaInteracaoEmMs: Date.now() }),
      )
    ).ok,
  ).toBe(true);
}
async function receber(e: EventoMensagemRecebida) {
  const r = await criarRecebedorMensagemAtendimento(atual).executar(e);
  expect(r.ok).toBe(true);
  if (r.ok) await worker.aposEntrada(canal, e, r.value);
  return r;
}
async function iniciarEspera() {
  await estado('aguardando_humano');
  const e = await evento('oi');
  await worker.aposEntrada(canal, e, 'ignorado_automacao');
  await enviar(e.correlacao);
}
const enviadas: MensagemSaidaAtendimento[] = [];
async function enviar(correlacao: string) {
  const m = await atual.reservarMensagem('loja', correlacao);
  if (m) {
    enviadas.push(m);
    await atual.concluirMensagem(m.idempotencia, { estado: 'enviada' });
  }
}
beforeEach(() => {
  enviadas.length = 0;
});
function textos() {
  return enviadas.map((m) => (m.conteudo.tipo === 'texto' ? m.conteudo.texto : '')).join('\n');
}
it.each(['online', 'indisponivel'] as const)(
  'responde horário publicado com IA %s, sem duplicar saída ou criar compra',
  async (modo) => {
    await atual.salvarPerfilLoja('loja', {
      ...criarPerfilLoja('Loja Teste'),
      horario: 'Segunda a sábado, 11h às 15h',
      endereco: 'Rua Pública, 1',
    });
    if (modo === 'online')
      provedor.responderAtendimento.mockResolvedValue({
        acao: 'responder_informacao',
        numeroPrato: null,
        informacoes: ['horario'],
      });
    else provedor.responderAtendimento.mockRejectedValue(new Error('Falha sintética'));
    const e = await evento('Qual o horário de vocês?');
    expect(await receber(e)).toMatchObject({ ok: true, value: 'orientacao_enfileirada' });
    await enviar(e.correlacao);
    expect(textos()).toContain('Segunda a sábado, 11h às 15h');
    expect(textos()).toContain('ATENDENTE');
    expect(enviadas).toHaveLength(1);
    expect(provedor.responderAtendimento).toHaveBeenCalledOnce();
    expect(JSON.stringify(provedor.responderAtendimento.mock.calls)).not.toContain(CONTATO);
    expect(await atual.listarPedidos('loja')).toEqual([]);
    await receber(e);
    await enviar(e.correlacao);
    expect(enviadas).toHaveLength(1);
  },
);

it.each(['restaurante', 'hortifruti'] as const)(
  'responde dúvida durante montagem de %s e retoma a etapa sem mudar escolhas',
  async (setor) => {
    await estado('automatica');
    const pedido = {
      ...criarPedidoAssistido(
        'montagem',
        dataOperacionalAtendimento(INICIO),
        INICIO,
        setor === 'restaurante',
      ),
      setor,
      etapa: 'modalidade' as const,
      endereco: 'Rua Privada, 10',
      ...(setor === 'hortifruti'
        ? { listaHortifruti: 'Banana 1 kg' }
        : {
            itens: [
              {
                prato,
                quantidade: 2,
                formato: 'QT',
                guarnicao: 'Batata',
                salada: 'Verde',
                observacoes: '',
              },
            ],
          }),
    };
    await atual.executar((t) => t.salvarPedido!('loja', CONTATO, pedido));
    provedor.responderAtendimento.mockResolvedValue({
      acao: 'responder_informacao',
      numeroPrato: null,
      informacoes: ['como_pedir', 'pagamento', 'fato_inexistente'],
    });
    const e = await evento('Como faço para pedir?');
    await receber(e);
    await enviar(e.correlacao);
    expect(provedor.responderAtendimento).toHaveBeenCalledOnce();
    expect(textos()).toContain('Suas escolhas continuam anotadas');
    expect(textos()).toContain('Como deseja receber');
    expect(textos()).not.toMatch(/Rua Privada|fato_inexistente/);
    expect((await atual.obterPedido('loja', pedido.id))?.pedido).toEqual(pedido);
    if (setor === 'hortifruti') {
      expect(textos()).toContain('lista de produtos');
      expect(textos()).not.toMatch(/guarnição|maquininha/);
    } else {
      expect(textos()).toContain('guarnição e salada');
      expect(textos()).toContain('maquininha acompanha');
    }
    expect(JSON.stringify(provedor.responderAtendimento.mock.calls)).not.toMatch(
      /Rua Privada|5511999999999/,
    );
  },
);

it.each(['humana', 'aguardando_humano', 'aguardando_ferramenta', 'encerrada'] as const)(
  'MENU retoma %s por iniciativa do cliente, sem liberar outro contato',
  async (anterior) => {
    await estado(anterior);
    await estado('humana', '5511888888888');
    const e = await evento('MENU');
    expect(await receber(e)).toMatchObject({ value: 'menu_enfileirado' });
    await enviar(e.correlacao);
    expect(textos()).toContain('*1 - Cardápio');
    expect(await atual.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
      value: { estado: 'menu_apresentado' },
    });
    expect(await atual.executar((t) => t.obterConversa('loja', '5511888888888'))).toMatchObject({
      value: { estado: 'humana' },
    });
    expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  },
);
it('MENU mantém supressão e preferências, não apaga pedido confirmado nem histórico', async () => {
  const p = {
    ...criarPedidoAssistido('pedido', dataOperacionalAtendimento(INICIO), INICIO),
    setor: 'hortifruti' as const,
    listaHortifruti: 'Banana 1 kg',
    estado: 'aguardando_revisao' as const,
    etapa: 'confirmacao' as const,
    modalidade: 'retirada' as const,
    formaPagamento: 'pix' as const,
  };
  expect((await atual.executar((t) => t.salvarPedido!('loja', CONTATO, p))).ok).toBe(true);
  await estado('aguardando_humano');
  banco
    .prepare('INSERT INTO preferencias_atendimento VALUES (?,?,?,?)')
    .run('loja', CONTATO, 'todas_proativas', INICIO);
  await receber(await evento('MENU'));
  expect((await atual.obterPedido('loja', p.id))?.pedido).toEqual(p);
  expect(await atual.historicoPedido('loja', p.id)).toHaveLength(1);
  expect(banco.prepare('SELECT COUNT(*) n FROM preferencias_atendimento').get()).toEqual({ n: 1 });
  await estado('suprimida');
  expect(await receber(await evento('MENU'))).toMatchObject({ value: 'ignorado_suprimido' });
});
it('MENU cancela somente o rascunho e preserva sua linha do tempo', async () => {
  const p = criarPedidoAssistido('rascunho', dataOperacionalAtendimento(INICIO), INICIO);
  await atual.executar((t) => t.salvarPedido!('loja', CONTATO, p));
  await estado('humana');
  await receber(await evento('MENU'));
  expect((await atual.obterPedido('loja', p.id))?.pedido.estado).toBe('cancelado');
  expect(await atual.historicoPedido('loja', p.id)).toHaveLength(2);
});
it('sequência distingue entradas no mesmo milissegundo e relógio remoto atrasado', async () => {
  await estado('humana');
  const primeira = await evento('MENU');
  const segunda = await evento('oi');
  expect(await receber(primeira)).toMatchObject({ value: 'menu_enfileirado' });
  const atrasada = { ...segunda, recebidaEmMs: INICIO - 10_000_000 };
  expect(await receber(atrasada)).not.toMatchObject({ value: 'ignorado_automacao' });
  const anterior = { ...primeira, correlacao: 'replay-antes-menu' };
  expect(await receber(anterior)).toMatchObject({ value: 'ignorado_automacao' });
});
it.each([-3_600_000, 3_600_000])(
  'pedido mantém etapas com relógio remoto deslocado %s ms',
  async (deslocamento) => {
    for (const texto of ['MENU', '1', '1', '1 EX', 'Batata', 'Verde']) {
      vi.setSystemTime(Date.now() + 1000);
      const e = await evento(texto);
      const recebido = { ...e, recebidaEmMs: e.recebidaEmMs + deslocamento };
      await receber(recebido);
      await enviar(recebido.correlacao);
    }
    const pedidos = await atual.listarPedidos('loja');
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]?.pedido).toMatchObject({
      estado: 'rascunho',
      etapa: 'modalidade',
      itens: [{ quantidade: 1, formato: 'EX', guarnicao: 'Batata', salada: 'Verde' }],
    });
    expect(pedidos[0]?.pedido.atualizadoEmMs).toBe(Date.now());
    expect(await atual.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
      value: { ultimaInteracaoEmMs: Date.now() },
    });
    expect(
      banco
        .prepare(
          'SELECT recebida_em_ms FROM eventos_atendimento ORDER BY recebida_em_ms DESC LIMIT 1',
        )
        .get(),
    ).toEqual({ recebida_em_ms: Date.now() + deslocamento });
  },
);
it('hortifruti responde espera e novas mensagens sem chamar IA, sugerir refeições ou alterar pedido', async () => {
  const pedido = {
    ...criarPedidoAssistido('hortifruti', dataOperacionalAtendimento(INICIO), INICIO),
    setor: 'hortifruti' as const,
    etapa: 'confirmacao' as const,
    estado: 'aguardando_revisao' as const,
    modalidade: 'retirada' as const,
    formaPagamento: 'pix' as const,
    listaHortifruti: 'Banana: 2 kg\nAbacaxi: 1 un',
  };
  await atual.executar((t) => t.salvarPedido!('loja', CONTATO, pedido));
  await iniciarEspera();
  enviadas.length = 0;
  vi.setSystemTime(INICIO + 300_000);
  await worker.processarEsperas(canal, 'loja', enviar);
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(enviadas).toHaveLength(1);
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  expect(textos()).toContain('Sua lista do hortifruti está anotada');
  expect(textos()).not.toContain('Peixe Frito');
  expect(textos()).not.toContain('escolha *1*');
  const nova = await evento('obrigada');
  await receber(nova);
  await enviar(nova.correlacao);
  const ref = await atual.continuidade.prepararEntrada(nova, sessao);
  expect(ref?.permiteIa).toBe(true);
  expect(await atual.continuidade.reservarIa(ref!)).toBe(false);
  expect(new IaPedidosSqlite(banco).reservarAtendimento(ref!)).toBe(false);
  const { pedido: _pedido, ...semPedido } = ref!;
  expect(new IaPedidosSqlite(banco).reservarAtendimento(semPedido)).toBe(false);
  expect(banco.prepare('SELECT COUNT(*) n FROM consultas_ia_pedido').get()).toEqual({ n: 0 });
  expect(enviadas).toHaveLength(2);
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  expect((await atual.obterPedido('loja', pedido.id))?.pedido).toEqual(pedido);
});
it('envia uma única ajuda aos cinco minutos e responde novas mensagens sem repetir o lembrete', async () => {
  await iniciarEspera();
  enviadas.length = 0;
  vi.setSystemTime(INICIO + 299_999);
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(enviadas).toHaveLength(0);
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  vi.setSystemTime(INICIO + 300_000);
  await worker.processarEsperas(canal, 'loja', enviar);
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(enviadas).toHaveLength(1);
  expect(textos()).toContain('Peixe Frito');
  expect(provedor.responderAtendimento).toHaveBeenCalledTimes(1);
  const nova = await evento('o que acompanha o peixe?');
  await receber(nova);
  await enviar(nova.correlacao);
  expect(enviadas).toHaveLength(2);
  expect(provedor.responderAtendimento).toHaveBeenCalledTimes(2);
});
it.each(['reconexao', 'atraso', 'reinicio'] as const)(
  'não drena lembretes velhos por %s',
  async (caso) => {
    await iniciarEspera();
    enviadas.length = 0;
    vi.setSystemTime(INICIO + (caso === 'atraso' ? 360_001 : 300_000));
    if (caso === 'reconexao') sessao = 'nova-sessao';
    if (caso === 'reinicio') {
      atual.fechar();
      atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
      sessao = 'novo-processo';
      worker = new ContinuidadeWhatsapp(atual.continuidade, provedor, registrar);
    }
    await worker.processarEsperas(canal, 'loja', enviar);
    expect(enviadas).toHaveLength(0);
    expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  },
);
it('assumir pausa IA e pulso; MENU continua utilizável, com auditoria e CAS', async () => {
  await iniciarEspera();
  await expect(
    atual.assumirConversa('loja', {
      contatoId: CONTATO,
      ultimaInteracaoEmMs: INICIO - 1,
      confirmado: true,
    }),
  ).rejects.toThrow('alterada');
  await atual.assumirConversa('loja', {
    contatoId: CONTATO,
    ultimaInteracaoEmMs: INICIO,
    confirmado: true,
  });
  vi.setSystemTime(INICIO + 300_000);
  enviadas.length = 0;
  await worker.processarEsperas(canal, 'loja', enviar);
  await receber(await evento('oi'));
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  expect(enviadas).toHaveLength(0);
  const menu = await evento('menu');
  await receber(menu);
  await enviar(menu.correlacao);
  expect(textos()).toContain('Cardápio');
  expect(
    banco.prepare('SELECT origem FROM auditoria_ciclos_atendimento ORDER BY geracao').all(),
  ).toEqual([{ origem: 'operador_assumiu' }, { origem: 'cliente_menu' }]);
});
it.each(['nova_entrada', 'assumir', 'preferencia', 'cardapio', 'config_ia', 'perfil'] as const)(
  'descarta resposta em voo quando muda %s',
  async (mudanca) => {
    await iniciarEspera();
    vi.setSystemTime(INICIO + 300_000);
    let liberar!: (r: RespostaIaAtendimento) => void;
    provedor.responderAtendimento.mockImplementationOnce(
      () =>
        new Promise((r) => {
          liberar = r;
        }),
    );
    enviadas.length = 0;
    const pulso = worker.processarEsperas(canal, 'loja', enviar);
    await vi.waitFor(() => {
      expect(provedor.responderAtendimento).toHaveBeenCalledOnce();
    });
    if (mudanca === 'nova_entrada') await evento('MENU');
    if (mudanca === 'assumir')
      await atual.assumirConversa('loja', {
        contatoId: CONTATO,
        ultimaInteracaoEmMs: INICIO,
        confirmado: true,
      });
    if (mudanca === 'preferencia')
      banco
        .prepare('INSERT INTO preferencias_atendimento VALUES (?,?,?,?)')
        .run('loja', CONTATO, 'promocoes_automaticas', Date.now());
    if (mudanca === 'cardapio')
      await atual.salvarConfiguracao('loja', { menu: { nomeLoja: 'Nova configuração' } });
    if (mudanca === 'config_ia')
      await atual.salvarConfiguracaoIaPedido('loja', configuracaoIaPedidoInicial());
    if (mudanca === 'perfil')
      await atual.salvarPerfilLoja('loja', { ...criarPerfilLoja(), horario: 'Horário mudou' });
    liberar({ acao: 'sugerir_prato', numeroPrato: 1 });
    await pulso;
    expect(enviadas).toHaveLength(0);
  },
);
it('consulta financeira numérica preserva proteção da espera mesmo sem telefone/Consumer', async () => {
  await estado('automatica');
  const submenu = await evento('4');
  await receber(submenu);
  const consulta = await evento('1');
  await receber(consulta);
  await enviar(consulta.correlacao);
  expect(textos()).toContain('conferir as informações mais recentes');
  enviadas.length = 0;
  vi.setSystemTime(INICIO + 300_000);
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(textos()).toContain('Nossa equipe vai conferir');
  expect(textos()).not.toContain('Peixe Frito');
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
});
it('falha de IA mantém resposta segura, sem segunda mensagem automática ou retry', async () => {
  await iniciarEspera();
  vi.setSystemTime(INICIO + 300_000);
  enviadas.length = 0;
  provedor.responderAtendimento.mockRejectedValueOnce(new Error('segredo-sintetico'));
  await worker.processarEsperas(canal, 'loja', enviar);
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(enviadas).toHaveLength(1);
  expect(textos()).toContain('Enquanto nossa equipe');
  expect(JSON.stringify(registrar.mock.calls)).not.toContain('segredo-sintetico');
});
it('contexto da IA remove identificadores, endereço, telefone e observações pessoais', async () => {
  await estado('automatica');
  const e = await evento('oi');
  const ref = await atual.continuidade.prepararEntrada(e, sessao);
  expect(ref).toBeDefined();
  const p = {
    ...criarPedidoAssistido('id-pessoal', dataOperacionalAtendimento(INICIO), INICIO),
    endereco: 'Rua PRIVADA',
    observacoes: 'cpf 99999999999',
  };
  const contexto = criarContextoRespostaAtendimento(
    { ...ref!, pedido: p },
    'Eu sou PESSOA cpf 99999999999 telefone 5511999999999 email privado@example.com',
  );
  expect(JSON.stringify(contexto)).not.toMatch(
    /99999999999|5511999999999|Rua PRIVADA|id-pessoal|PESSOA|privado@example/,
  );
});
it.each(['Travessa do Frango\n10?', 'Av. Frango s/n?', 'Alameda Frango\n10?'])(
  'omite endereço da pergunta mesmo quando palavras coincidem com o catálogo: %s',
  async (pergunta) => {
    await estado('automatica');
    const ref = await atual.continuidade.prepararEntrada(await evento('oi'), sessao);
    const contexto = criarContextoRespostaAtendimento(
      {
        ...ref!,
        configuracao: {
          ...ref!.configuracao,
          publicacaoCardapio: {
            data: dataOperacionalAtendimento(INICIO),
            opcoesPedidos: '',
            pratos: [{ ...prato, nome: 'Travessa do Frango Alameda' }],
          },
        },
      },
      pergunta,
    );
    expect(contexto.pergunta).toBe('[omitido]');
  },
);
it('recusa contexto reativo cuja entrada posterior já chegou antes da preparação', async () => {
  await iniciarEspera();
  vi.setSystemTime(INICIO + 300_000);
  enviadas.length = 0;
  const antiga = await evento('me mostre o peixe');
  await evento('MENU');
  await worker.aposEntrada(canal, antiga, 'ignorado_automacao');
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  expect(await atual.reservarMensagem('loja', antiga.correlacao)).toBeUndefined();
});
it('ATENDENTE não vira restrição financeira permanente: ajuda única continua disponível após 5 min', async () => {
  await estado('automatica');
  const e = await evento('ATENDENTE');
  await receber(e);
  await enviar(e.correlacao);
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
  vi.setSystemTime(INICIO + 300_000);
  enviadas.length = 0;
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(provedor.responderAtendimento).toHaveBeenCalledOnce();
  expect(textos()).toContain('Peixe Frito');
});
it.each(['ATENDENTE', 'HUMANO', 'falar com atendente'])(
  'prioriza %s em espera sem sugestão/IA',
  async (texto) => {
    await iniciarEspera();
    vi.setSystemTime(INICIO + 300_000);
    enviadas.length = 0;
    provedor.responderAtendimento.mockResolvedValue({ acao: 'sugerir_prato', numeroPrato: 1 });
    const e = await evento(texto);
    await receber(e);
    await enviar(e.correlacao);
    expect(provedor.responderAtendimento).not.toHaveBeenCalled();
    expect(textos()).toContain('Nossa equipe vai conferir');
    expect(textos()).not.toContain('Peixe Frito');
  },
);
it('idempotência contextual isola duas lojas com a mesma correlação', async () => {
  await atual.salvarConfiguracao('outra', { menu: { nomeLoja: 'Outra loja' } });
  await estado('automatica');
  await atual.executar((t) =>
    t.salvarConversa('outra', CONTATO, { estado: 'automatica', ultimaInteracaoEmMs: INICIO }),
  );
  const e = await evento('oi');
  for (const lojaId of ['loja', 'outra']) {
    const sequenciaRecepcao =
      lojaId === 'loja'
        ? e.sequenciaRecepcao
        : await atual.registrarChegada(lojaId, CONTATO, Date.now());
    const ref = await atual.continuidade.prepararEntrada(
      { ...e, lojaId, sequenciaRecepcao },
      sessao,
    );
    expect(ref).toBeDefined();
    expect(await atual.continuidade.concluirResposta(ref!, { texto: 'Ajuda' })).toBe(true);
    const m = await atual.reservarMensagem(lojaId, e.correlacao);
    expect(m?.lojaId).toBe(lojaId);
    await atual.concluirMensagem(m!.idempotencia, { estado: 'enviada' });
  }
  expect(banco.prepare('SELECT COUNT(*) n FROM outbox_atendimento').get()).toEqual({ n: 2 });
});
it('retém sequência referenciada e remove chegada antiga sem eventos/saídas operacionais', async () => {
  const ciclos = new CiclosAtendimentoSqlite(banco);
  ciclos.registrarChegada('loja', 'antigo', INICIO - 1000);
  const e = await evento('menu');
  await receber(e);
  ciclos.aplicarRetencao(INICIO + 1);
  expect(ciclos.sequenciaAtual('loja', 'antigo')).toBeNull();
  expect(ciclos.sequenciaAtual('loja', CONTATO)).toBe(1);
  expect(ciclos.geracao('loja', CONTATO)).toBe(1);
});
it('reconfere configuração até o limite do envio mesmo após reservar a saída contextual', async () => {
  await iniciarEspera();
  vi.setSystemTime(INICIO + 300_000);
  let correlacao = '';
  await worker.processarEsperas(canal, 'loja', (valor) => {
    correlacao = valor;
    return Promise.resolve();
  });
  const m = await atual.reservarMensagem('loja', correlacao);
  expect(m).toBeDefined();
  expect(await atual.continuidade.saidaVigente(m!)).toBe(true);
  await atual.salvarConfiguracao('loja', { menu: { nomeLoja: 'Cardápio/configuração mudou' } });
  expect(await atual.continuidade.saidaVigente(m!)).toBe(false);
  await atual.concluirMensagem(m!.idempotencia, { estado: 'falha_confirmada' });
});
it('cotas diárias compartilhadas sobrevivem a MENU e impedem novas chamadas de IA', async () => {
  await iniciarEspera();
  vi.setSystemTime(INICIO + 300_000);
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
    maxConsultasPedido: 1,
  });
  await worker.processarEsperas(canal, 'loja', enviar);
  const menu = await evento('MENU');
  await receber(menu);
  await estado('aguardando_humano');
  const nova = await evento('oi');
  await worker.aposEntrada(canal, nova, 'ignorado_automacao');
  vi.setSystemTime(INICIO + 600_000);
  await worker.processarEsperas(canal, 'loja', enviar);
  expect(provedor.responderAtendimento).toHaveBeenCalledTimes(1);
});
it('integração main preserva resposta financeira válida com continuidade habilitada', async () => {
  await estado('automatica');
  let observador!: (m: MensagemWhatsappRecebida) => void;
  const enviarMensagemAtendimento = vi.fn((_m: MensagemSaidaAtendimento) => Promise.resolve({}));
  const adapter = {
    ...canal,
    enviarMensagemAtendimento,
    observarMensagens: (o: typeof observador) => {
      observador = o;
      return () => undefined;
    },
  };
  const atendimento = new AtendimentoWhatsapp(atual, {
    registrarFalha: registrar,
    assistenteContinuidade: provedor,
    consultarFinanceiro: () =>
      Promise.resolve({
        texto: 'Saldo sintético: R$ 10,00',
        exigeHumano: false,
        validaAteEmMs: INICIO + 60_000,
        sessaoCanalId: sessao,
      }),
  });
  atendimento.observar(adapter, 'loja');
  observador({
    contatoId: CONTATO,
    correlacao: 'saldo-main',
    recebidaEmMs: INICIO,
    conteudo: { tipo: 'texto', texto: 'saldo' },
  });
  await atendimento.encerrar();
  expect(enviarMensagemAtendimento.mock.calls[0]?.[0]).toMatchObject({
    conteudo: { texto: 'Saldo sintético: R$ 10,00' },
    validaAteEmMs: INICIO + 60_000,
    sessaoCanalId: sessao,
  });
  expect(provedor.responderAtendimento).not.toHaveBeenCalled();
});
it('temporizador do main envia uma vez e para no encerramento', async () => {
  await iniciarEspera();
  const enviarMensagemAtendimento = vi.fn((_m: MensagemSaidaAtendimento) => Promise.resolve({}));
  const atendimento = new AtendimentoWhatsapp(atual, {
    registrarFalha: registrar,
    assistenteContinuidade: provedor,
  });
  atendimento.observar(
    { ...canal, enviarMensagemAtendimento, observarMensagens: () => () => undefined },
    'loja',
  );
  vi.setSystemTime(INICIO + 299_000);
  await vi.advanceTimersByTimeAsync(1000);
  await vi.waitFor(() => {
    expect(enviarMensagemAtendimento).toHaveBeenCalledOnce();
  });
  await vi.advanceTimersByTimeAsync(2000);
  await atendimento.encerrar();
  expect(enviarMensagemAtendimento).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
