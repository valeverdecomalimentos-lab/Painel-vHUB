import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import type { EventoMensagemRecebida } from '@contracts/index';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import {
  criarAssistentePedidoIa,
  type AssistentePedido,
} from '@application/atendimento/interpretar-pedido-ia';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';
import { criarDocumentoPedido } from '@infrastructure/impressao/documento-pedido';
import { criarPerfilLoja } from '@contracts/perfil-loja';

const prato = {
  id: 'bisteca',
  nome: 'Bisteca Suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita', 'Aipim frito'],
  opcoesSalada: ['Verde', 'Mista'],
};
let pasta = '';
let banco: PersistenciaAtendimentoSqlite | undefined;
afterEach(async () => {
  banco?.fechar();
  banco = undefined;
  if (pasta) await rm(pasta, { recursive: true, force: true });
});
function entrada(texto: string, correlacao: string): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: '11999999999',
    correlacao,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto },
  };
}
async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-pedido-'));
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Loja sintética' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(Date.now()),
          opcoesPedidos: '',
          somenteQuentinhas: false,
          pratos: [prato],
        },
        cardapioTexto: 'Cardápio',
      },
    },
  ]);
  return banco;
}
describe('Pedido e outbox na mesma transação', () => {
  async function prepararNatural() {
    const atual = await preparar();
    const opcoesSalada = ['Salada Verde', 'Salada Mista', 'Vinagrete', 'Sem Salada'];
    await atual.salvarConfiguracao('loja', {
      menu: { nomeLoja: 'Loja Teste' },
      publicacaoCardapio: {
        data: dataOperacionalAtendimento(Date.now()),
        opcoesPedidos: '',
        pratos: [
          { ...prato, opcoesSalada },
          { ...prato, id: 'peixe', nome: 'Isca de Peixe - Linguado', opcoesSalada },
        ],
      },
    });
    return atual;
  }
  it.each(['juntos', 'fragmentados'] as const)(
    'preserva quantidade antes do prato, recusa vinagrete e aproveita endereço/PIX %s sem pausar',
    async (modo) => {
      let atual = await prepararNatural();
      async function receber(texto: string, id: string) {
        expect(
          await criarRecebedorMensagemAtendimento(atual).executar(entrada(texto, id)),
        ).toMatchObject({ ok: true, value: 'encaminhado_para_intencao' });
        expect(await atual.executar((t) => t.obterConversa('loja', '11999999999'))).toMatchObject({
          value: { estado: 'automatica' },
        });
      }
      await receber('Bom dia.\nQual o cardápio de hoje.', 'cardapio-natural');
      const saida = await atual.reservarMensagem('loja', 'cardapio-natural');
      expect(saida?.conteudo).toMatchObject({ texto: expect.stringContaining('Isca de Peixe') });
      await atual.concluirMensagem(saida!.idempotencia, { estado: 'enviada' });
      await receber('Queria uma quentinha.', 'quantidade-primeiro');
      const antesDoCardapio = (await atual.listarPedidos('loja'))[0]!.pedido;
      await receber('Bom dia. Qual o cardápio de hoje?', 'cardapio-durante-montagem');
      expect((await atual.listarPedidos('loja'))[0]!.pedido).toEqual(antesDoCardapio);
      expect((await atual.listarPedidos('loja'))[0]!.pedido.quantidadePendente).toBe(1);
      atual.fechar();
      atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
      banco = atual;
      await receber('Isca de peixe sem vinagrete', 'prato-negativa');
      expect((await atual.listarPedidos('loja'))[0]!.pedido).toMatchObject({
        etapa: 'guarnicao',
        itens: [{ quantidade: 1, salada: null, observacoes: 'sem vinagrete' }],
      });
      await receber('2', 'guarnicao');
      if (modo === 'juntos')
        await receber('Rua Sintética\n808 Bairro Teste\nPagamento no pix', 'dados-juntos');
      else {
        await receber('Rua Sintética', 'rua-parcial');
        expect((await atual.listarPedidos('loja'))[0]!.pedido.endereco).toBe('Rua Sintética');
        expect((await atual.listarPedidos('loja'))[0]!.pedido.enderecoPendente).toBeUndefined();
        await receber('Pagamento no pix', 'pagamento');
      }
      expect((await atual.listarPedidos('loja'))[0]!.pedido).toMatchObject({
        etapa: 'salada',
        endereco: modo === 'juntos' ? 'Rua Sintética 808 Bairro Teste' : 'Rua Sintética',
        formaPagamento: 'pix',
        itens: [{ guarnicao: 'Aipim frito' }],
      });
      expect(await atual.listarPedidos('loja', { grupo: 'cozinha' })).toEqual([]);
      await receber('Sem salada', 'salada');
      await receber('entrega', 'modalidade');
      const pedido = (await atual.listarPedidos('loja', { grupo: 'conferencia' }))[0]!.pedido;
      expect(pedido).toMatchObject({
        recebidoNaPrevia: true,
        modalidade: 'entrega',
        formaPagamento: 'pix',
        itens: [{ quantidade: 1, salada: 'Sem Salada' }],
      });
      expect(pedido.quantidadePendente).toBeUndefined();
      const html = criarDocumentoPedido(
        criarPerfilLoja(),
        pedido,
        { nome: null, telefone: null },
        null,
      );
      expect(html.split('sem vinagrete')).toHaveLength(2);
      expect(html).toContain(
        modo === 'juntos' ? 'Rua Sintética 808 Bairro Teste' : 'Rua Sintética',
      );
    },
  );
  it.each(['sem_ia', 'indisponivel', 'invalida', 'recusa', 'primeira_mensagem'] as const)(
    'pedido inteiro em uma mensagem segue para retirada sem pagamento com IA %s',
    async (modo) => {
      const atual = await prepararNatural();
      await atual.salvarConfiguracaoIaPedido('loja', {
        ...configuracaoIaPedidoInicial(),
        habilitada: !['sem_ia', 'primeira_mensagem'].includes(modo),
        modelo: 'gemini-sintetico',
      });
      const interpretar =
        modo === 'recusa'
          ? vi.fn().mockResolvedValue({ exigeHumano: true, escolhas: [] })
          : modo === 'invalida'
            ? vi.fn().mockResolvedValue({
                exigeHumano: false,
                escolhas: [{ campo: 'prato', valor: '99', trecho: 'bisteca' }],
              })
            : vi.fn().mockRejectedValue(new Error('IA indisponível'));
      const receber = criarRecebedorMensagemAtendimento(
        atual,
        undefined,
        Date.now,
        criarAssistentePedidoIa(atual, { interpretar }),
      );
      if (modo !== 'primeira_mensagem')
        expect((await receber.executar(entrada('Cardápio', 'cardapio-norma'))).ok).toBe(true);
      expect(
        (
          await receber.executar(
            entrada('Quero 1 quentinha de bisteca com batata frita sem salada.', 'norma'),
          )
        ).ok,
      ).toBe(true);
      expect((await atual.listarPedidos('loja'))[0]!.pedido).toMatchObject({
        etapa: 'modalidade',
        itens: [
          { quantidade: 1, guarnicao: 'Batata frita', salada: 'Sem Salada', observacoes: '' },
        ],
      });
      expect((await receber.executar(entrada('retirada na loja', 'retirada-norma'))).ok).toBe(true);
      expect(await atual.listarPedidos('loja', { grupo: 'cozinha' })).toEqual(
        await atual.listarPedidos('loja'),
      );
      const pedido = (await atual.listarPedidos('loja', { grupo: 'cozinha' }))[0]!.pedido;
      expect(pedido).toMatchObject({
        recebidoNaPrevia: true,
        pagamentoNaRetirada: true,
        formaPagamento: null,
        modalidade: 'retirada',
      });
      const mensagem = await atual.reservarMensagem('loja', 'retirada-norma');
      expect(mensagem?.conteudo).toMatchObject({
        texto: expect.stringContaining('Pedido recebido e confirmado'),
      });
      expect(JSON.stringify(mensagem?.conteudo)).not.toContain('Como prefere pagar');
      if (modo === 'primeira_mensagem') {
        expect(
          (await receber.executar(entrada('Qual o cardápio de hoje?', 'cardapio-recebido'))).ok,
        ).toBe(true);
        expect((await atual.listarPedidos('loja'))[0]!.pedido).toEqual(pedido);
        expect(await atual.listarPedidos('loja')).toHaveLength(1);
      }
      expect(
        criarDocumentoPedido(criarPerfilLoja(), pedido, { nome: null, telefone: null }, null),
      ).toContain('Na retirada');
    },
  );
  it('IA pode completar escolhas após quantidade antecipada, sem inventar salada recusada ou enviar endereço', async () => {
    const atual = await prepararNatural();
    await atual.salvarConfiguracaoIaPedido('loja', {
      ...configuracaoIaPedidoInicial(),
      habilitada: true,
      modelo: 'gemini-sintetico',
    });
    const interpretar = vi.fn().mockResolvedValue({
      exigeHumano: false,
      escolhas: [
        { campo: 'prato', valor: '2', trecho: 'Isca de peixe' },
        { campo: 'guarnicao', valor: 'Aipim frito', trecho: 'aipim' },
        { campo: 'observacao', valor: 'sem vinagrete', trecho: 'sem vinagrete' },
      ],
    });
    const receber = criarRecebedorMensagemAtendimento(
      atual,
      undefined,
      Date.now,
      criarAssistentePedidoIa(atual, { interpretar }),
    );
    for (const [n, texto] of [
      'Cardápio',
      'Queria uma quentinha.',
      'Isca de peixe, aipim, sem vinagrete',
    ].entries())
      expect((await receber.executar(entrada(texto, `ia-natural-${String(n)}`))).ok).toBe(true);
    expect(interpretar).toHaveBeenCalledOnce();
    expect(interpretar.mock.calls[0]![1]).toMatchObject({ quantidadePendente: 1 });
    expect((await atual.listarPedidos('loja'))[0]!.pedido).toMatchObject({
      etapa: 'salada',
      itens: [
        { quantidade: 1, guarnicao: 'Aipim frito', salada: null, observacoes: 'sem vinagrete' },
      ],
    });
  });
  it('seis quentinhas com escolhas distintas só entram na cozinha após o último dado, sem IA', async () => {
    const atual = await preparar();
    const pratos = [
      prato,
      { ...prato, id: 'frango', nome: 'Frango' },
      { ...prato, id: 'peixe', nome: 'Peixe' },
    ];
    await atual.salvarConfiguracao('loja', {
      menu: { nomeLoja: 'Teste' },
      publicacaoCardapio: {
        data: dataOperacionalAtendimento(Date.now()),
        opcoesPedidos: '',
        pratos,
      },
    });
    let sequencia = 0;
    async function receber(texto: string) {
      expect(
        (
          await criarRecebedorMensagemAtendimento(atual).executar(
            entrada(texto, `varias-${String(++sequencia)}`),
          )
        ).ok,
      ).toBe(true);
    }
    await receber('oi');
    expect(await atual.listarPedidos('loja', { grupo: 'cozinha' })).toEqual([]);
    await receber('1');
    expect(await atual.listarPedidos('loja', { grupo: 'rascunhos' })).toEqual([]);
    const escolhas = [
      ['1', '1', '1', '1'],
      ['1', '1', '2', '2'],
      ['2', '1', '1', '2'],
      ['2', '1', '2', '1'],
      ['3', '1', '1', '1'],
      ['3', '1', '2', '2'],
    ];
    for (const [indice, respostas] of escolhas.entries()) {
      if (indice) await receber(indice === 1 ? 'mais uma quentinha' : 'MAIS');
      for (const texto of respostas) await receber(texto);
      expect(await atual.listarPedidos('loja', { grupo: 'cozinha' })).toEqual([]);
      expect(
        (await atual.listarPedidos('loja', { grupo: 'rascunhos' }))[0]?.pedido.itens,
      ).toHaveLength(indice + 1);
    }
    await receber('retirada');
    const prontos = await atual.listarPedidos('loja', { grupo: 'cozinha' });
    expect(prontos).toHaveLength(1);
    const pedido = prontos[0]!.pedido;
    expect(pedido.recebidoNaPrevia).toBe(true);
    expect(pedido.itens.map((i) => [i.prato.nome, i.quantidade, i.guarnicao, i.salada])).toEqual([
      ['Bisteca Suína', 1, 'Batata frita', 'Verde'],
      ['Bisteca Suína', 1, 'Aipim frito', 'Mista'],
      ['Frango', 1, 'Batata frita', 'Mista'],
      ['Frango', 1, 'Aipim frito', 'Verde'],
      ['Peixe', 1, 'Batata frita', 'Verde'],
      ['Peixe', 1, 'Aipim frito', 'Mista'],
    ]);
    const html = criarDocumentoPedido(
      criarPerfilLoja(),
      pedido,
      { nome: 'Teste', telefone: '5511999999999' },
      null,
    );
    expect(html).toContain('Prato 6');
    expect(html).toContain('Bisteca Suína');
    expect(html).toContain('Frango');
    expect(html).toContain('Peixe');
    expect(await atual.listarPedidos('loja', { grupo: 'rascunhos' })).toEqual([]);
  });
  it.each(['1', '2', 'cartão ou PIX', 'Não, cartão ou PIX'])(
    'novo roteiro usa só quentinha e pagamento simplificado %s, preservando troco ao reiniciar',
    async (pagamento) => {
      let atual = await preparar();
      await atual.salvarConfiguracao('loja', {
        menu: { nomeLoja: 'Loja' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(Date.now()),
          opcoesPedidos: '',
          pratos: [prato],
        },
      });
      await atual.salvarConfiguracaoIaPedido('loja', {
        ...configuracaoIaPedidoInicial(),
        habilitada: true,
        modelo: 'gemini-sintetico',
      });
      const interpretar = vi.fn().mockRejectedValue(new Error('IA indisponível'));
      const receber = criarRecebedorMensagemAtendimento(
        atual,
        undefined,
        Date.now,
        criarAssistentePedidoIa(atual, { interpretar }),
      );
      for (const [i, texto] of [
        'MENU',
        '1',
        '1',
        '2',
        '1',
        '1',
        'entrega',
        'Rua Teste, 10',
        pagamento,
      ].entries())
        expect((await receber.executar(entrada(texto, `quentinha-${String(i)}`))).ok).toBe(true);
      let pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
      expect(pedido).toMatchObject({
        somenteQuentinhas: true,
        modalidade: 'entrega',
        itens: [{ quantidade: 2, formato: 'QT' }],
      });
      if (pagamento === '1') {
        expect(pedido.etapa).toBe('troco');
        atual.fechar();
        banco = undefined;
        atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
        banco = atual;
        expect(
          (
            await criarRecebedorMensagemAtendimento(
              atual,
              undefined,
              Date.now,
              criarAssistentePedidoIa(atual, { interpretar }),
            ).executar(entrada('troco para 100', 'troco'))
          ).ok,
        ).toBe(true);
        pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
        expect(pedido.troco).toBe('Troco para R$ 100,00');
      } else expect(pedido.formaPagamento).toBe('maquininha');
      expect(pedido.etapa).toBe('confirmacao');
      expect(pedido.estado).toBe('aguardando_revisao');
      expect(pedido.recebidoNaPrevia).toBe(true);
      expect(interpretar).not.toHaveBeenCalled();
    },
  );
  it.each([false, true])(
    'escolhas agrupadas chegam à revisão sem depender de IA habilitada=%s',
    async (habilitada) => {
      const atual = await preparar();
      await atual.salvarConfiguracaoIaPedido('loja', {
        ...configuracaoIaPedidoInicial(),
        habilitada,
        modelo: 'gemini-sintetico',
      });
      const interpretar = vi.fn().mockRejectedValue(new Error('Provedor indisponível'));
      const receber = criarRecebedorMensagemAtendimento(
        atual,
        undefined,
        Date.now,
        criarAssistentePedidoIa(atual, { interpretar }),
      );
      for (const [i, texto] of [
        'MENU',
        '1',
        'Quero 2QT de Bisteca Suína, aipim, verde, retirada, PIX',
      ].entries())
        expect((await receber.executar(entrada(texto, `agrupado-${String(i)}`))).ok).toBe(true);
      const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
      expect(pedido).toMatchObject({
        estado: 'aguardando_revisao',
        recebidoNaPrevia: true,
        etapa: 'confirmacao',
        modalidade: 'retirada',
        formaPagamento: 'pix',
        itens: [{ quantidade: 2, formato: 'QT' }],
      });
      expect(interpretar).not.toHaveBeenCalled();
      const liberado = await atual.revisarPedido('loja', {
        id: pedido.id,
        revisao: pedido.revisao,
        acao: 'aprovar',
      });
      expect(liberado.pedido).toMatchObject({ estado: 'aprovado', recebidoNaPrevia: true });
    },
  );
  it.each([0, 800])(
    'preserva os quatro pratos ativos entre dez slots na legenda com texto de %s caracteres',
    async (tamanhoLegenda) => {
      const atual = await preparar();
      const pratos = Array.from({ length: 10 }, (_, i) => ({
        ...prato,
        id: `slot-${String(i)}`,
        nome: `Prato do slot ${String(i + 1)}`,
        publicado: [1, 3, 6, 9].includes(i),
        acompanhamentos: ['Arroz', 'Feijão', 'Farofa', 'Legumes refogados'],
      }));
      await atual.salvarConfiguracao('loja', {
        menu: { nomeLoja: 'Loja' },
        cardapioTexto: 'x'.repeat(tamanhoLegenda),
        cardapioImagem: {
          arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
          nomeArquivo: 'cardapio.png',
        },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(Date.now()),
          opcoesPedidos: '',
          somenteQuentinhas: false,
          pratos,
        },
      });
      const receber = criarRecebedorMensagemAtendimento(atual);
      await receber.executar(entrada('MENU', 'menu'));
      expect((await receber.executar(entrada('1', 'cardapio'))).ok).toBe(true);
      const resposta = await atual.reservarMensagem('loja', 'cardapio');
      expect(resposta?.conteudo.tipo).toBe('imagem');
      if (resposta?.conteudo.tipo !== 'imagem') throw new Error('Esperada imagem com os pratos.');
      expect(resposta.conteudo.legenda).toContain('*1. Prato do slot 2*');
      expect(resposta.conteudo.legenda).toContain('*2. Prato do slot 4*');
      expect(resposta.conteudo.legenda).toContain('*3. Prato do slot 7*');
      expect(resposta.conteudo.legenda).toContain('*4. Prato do slot 10*');
      expect(resposta.conteudo.legenda).not.toContain('Prato do slot 1*');
      expect(resposta.conteudo.legenda).toContain('Para pedir');
      expect(resposta.conteudo.legenda!.length).toBeLessThanOrEqual(1024);
      expect(await atual.reservarMensagem('loja', 'cardapio')).toBeUndefined();
      await atual.concluirMensagem(resposta.idempotencia, { estado: 'enviada' });
      await receber.executar(entrada('10', 'slot-oculto'));
      expect((await atual.listarPedidos('loja'))[0]?.pedido.itens).toHaveLength(0);
      expect((await receber.executar(entrada('3', 'escolha'))).ok).toBe(true);
      expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]?.prato.id).toBe('slot-6');
    },
  );
  it('usa uma resposta de texto com todos os pratos quando a lista de nomes excede a legenda', async () => {
    const atual = await preparar();
    const pratos = Array.from({ length: 14 }, (_, i) => ({
      ...prato,
      id: `slot-${String(i)}`,
      nome: `${String(i)}${'a'.repeat(79 - String(i).length)}`,
      acompanhamentos: [],
      incluiGuarnicao: false,
      opcoesGuarnicao: [],
      opcoesSalada: ['Verde'],
    }));
    await atual.salvarConfiguracao('loja', {
      menu: { nomeLoja: 'Loja' },
      cardapioImagem: {
        arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
        nomeArquivo: 'cardapio.png',
      },
      publicacaoCardapio: {
        data: dataOperacionalAtendimento(Date.now()),
        opcoesPedidos: '',
        somenteQuentinhas: false,
        pratos,
      },
    });
    const receber = criarRecebedorMensagemAtendimento(atual);
    await receber.executar(entrada('MENU', 'menu'));
    expect((await receber.executar(entrada('1', 'cardapio'))).ok).toBe(true);
    const resposta = await atual.reservarMensagem('loja', 'cardapio');
    if (resposta?.conteudo.tipo !== 'texto') throw new Error('Esperada lista completa em texto.');
    for (const p of pratos) expect(resposta.conteudo.texto).toContain(p.nome);
    expect(resposta.conteudo.texto).toContain('Para pedir');
    expect(resposta.conteudo.texto.length).toBeLessThanOrEqual(4096);
    expect(resposta.validaAteEmMs).toBeDefined();
    expect(await atual.reservarMensagem('loja', 'cardapio')).toBeUndefined();
  });
  it.each(['1qt', 'Quentinha'])(
    'pedido com %s e observação negativa recebe a prévia automaticamente sem IA',
    async (respostaFormato) => {
      const atual = await preparar();
      await atual.salvarConfiguracaoIaPedido('loja', {
        ...configuracaoIaPedidoInicial(),
        habilitada: true,
        modelo: 'gemini-sintetico',
      });
      const interpretar = vi.fn();
      const receber = criarRecebedorMensagemAtendimento(
        atual,
        undefined,
        Date.now,
        criarAssistentePedidoIa(atual, { interpretar }),
      );
      for (const [i, texto] of ['oi', '1', '1', respostaFormato].entries())
        expect((await receber.executar(entrada(texto, `inicio${String(i)}`))).ok).toBe(true);
      if (respostaFormato === 'Quentinha') {
        expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]).toMatchObject({
          quantidade: null,
          formato: 'QT',
        });
        await receber.executar(entrada('Uma pessoa..', 'quantidade'));
      }
      for (const [i, texto] of ['1', '1', '2', 'PIX'].entries())
        expect((await receber.executar(entrada(texto, `fim${String(i)}`))).ok).toBe(true);
      const p = (await atual.listarPedidos('loja'))[0]!.pedido;
      expect(p).toMatchObject({
        etapa: 'confirmacao',
        estado: 'aguardando_revisao',
        recebidoNaPrevia: true,
        modalidade: 'retirada',
        formaPagamento: 'pix',
        itens: [{ quantidade: 1, formato: 'QT' }],
      });
      expect(interpretar).not.toHaveBeenCalled();
      await receber.executar(entrada('CONFIRMAR', 'confirmar'));
      expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
    },
  );
  it.each(['bem passado', 'com pouco sal'])(
    'observação livre %s na modalidade sobrevive reinício e aparece no resumo sem IA',
    async (observacao) => {
      let atual = await preparar();
      const receber = criarRecebedorMensagemAtendimento(atual);
      for (const [i, texto] of ['oi', '1', '1', '1qt', '1', '1', observacao].entries())
        expect((await receber.executar(entrada(texto, `n${String(i)}`))).ok).toBe(true);
      expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]?.observacoes).toBe(observacao);
      atual.fechar();
      banco = undefined;
      atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
      banco = atual;
      const retomar = criarRecebedorMensagemAtendimento(atual);
      for (const [i, texto] of ['retirada', 'PIX'].entries())
        expect((await retomar.executar(entrada(texto, `r${String(i)}`))).ok).toBe(true);
      const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
      expect(pedido).toMatchObject({
        etapa: 'confirmacao',
        estado: 'aguardando_revisao',
        recebidoNaPrevia: true,
      });
      expect(pedido.itens[0]?.observacoes).toBe(observacao);
      expect((await atual.reservarMensagem('loja', 'r1'))?.conteudo).toMatchObject({
        texto: expect.stringContaining(observacao),
      });
      expect((await retomar.executar(entrada('CONFIRMAR', 'confirmacao'))).ok).toBe(true);
      expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
    },
  );
  it.each(['audio', 'imagem', 'documento'] as const)(
    'mídia %s na observação não vira vazio nem avança o pedido',
    async (categoria) => {
      const atual = await preparar();
      const receber = criarRecebedorMensagemAtendimento(atual);
      for (const [i, texto] of ['oi', '1', '1', '1qt', '1', '1'].entries())
        await receber.executar(entrada(texto, `i${String(i)}`));
      const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
      const evento: EventoMensagemRecebida = {
        ...entrada('', 'midia'),
        conteudo: { tipo: 'midia_nao_processada', categoria },
      };
      expect((await receber.executar(evento)).ok).toBe(true);
      expect((await atual.listarPedidos('loja'))[0]!.pedido).toEqual(anterior);
      expect((await atual.reservarMensagem('loja', 'midia'))?.conteudo).toMatchObject({
        texto: expect.stringContaining('enviar sua resposta por escrito'),
      });
    },
  );
  it.each([
    { mensagens: ['oi', '1', '3', '1 ex', 'batata', 'verde', '2', '1', '1'] },
    {
      mensagens: [
        'oi',
        'quero o cardápio',
        'quero peixe',
        '1 EX',
        'quero batata',
        'salada verde',
        'finalizar',
        'quero retirada',
        'quero PIX',
        'sem observações',
        'confirmar',
      ],
    },
  ])(
    'reproduz pedido por teclado ou texto sem handoff falso, sem API e após reinício: $mensagens',
    async ({ mensagens }) => {
      let atual = await preparar();
      const peixe = {
        ...prato,
        id: 'peixe',
        nome: 'Filé de Peixe Frito',
        opcoesGuarnicao: ['Batata frita', 'Aipim', 'Purê de Batata'],
        opcoesSalada: ['Salada Verde', 'Salada Mista', 'Vinagrete'],
      };
      await atual.salvarConfiguracao('loja', {
        menu: { nomeLoja: 'Loja' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(Date.now()),
          opcoesPedidos: '',
          somenteQuentinhas: false,
          pratos: [prato, { ...prato, id: 'frango', nome: 'Frango Grelhado' }, peixe],
        },
      });
      await atual.salvarConfiguracaoIaPedido('loja', {
        ...configuracaoIaPedidoInicial(),
        habilitada: true,
        modelo: 'gemini-sintetico',
      });
      const interpretar = vi
        .fn()
        .mockRejectedValue(new Error('Não deve precisar de IA para escolha simples'));
      for (const [i, mensagem] of mensagens.entries()) {
        const receber = criarRecebedorMensagemAtendimento(
          atual,
          undefined,
          Date.now,
          criarAssistentePedidoIa(atual, { interpretar }),
        );
        expect((await receber.executar(entrada(mensagem, `fluxo${String(i)}`))).ok).toBe(true);
        if (i === 4) {
          expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({ etapa: 'salada' });
          expect(await atual.executar((t) => t.obterConversa('loja', '11999999999'))).toMatchObject(
            { value: { estado: 'automatica' } },
          );
          const resposta = await atual.reservarMensagem('loja', 'fluxo4');
          expect(resposta?.conteudo).toMatchObject({
            texto: expect.stringContaining('*Escolha a salada*'),
          });
          await atual.concluirMensagem(resposta!.idempotencia, { estado: 'enviada' });
          atual.fechar();
          banco = undefined;
          atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
          banco = atual;
        }
      }
      expect(interpretar).not.toHaveBeenCalled();
      const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
      expect(pedido).toMatchObject({
        estado: 'aguardando_revisao',
        modalidade: 'retirada',
        formaPagamento: 'pix',
      });
      expect(pedido.itens[0]).toMatchObject({
        prato: peixe,
        quantidade: 1,
        formato: 'EX',
        guarnicao: 'Batata frita',
        salada: 'Salada Verde',
      });
    },
  );
  it.each(['2 QT e 3 EX', '2 QT com salada Verde, sem feijao e Aipim'])(
    'não aplica parcialmente %s mesmo se a IA devolver só a primeira escolha',
    async (mensagem) => {
      const atual = await preparar();
      const receberLocal = criarRecebedorMensagemAtendimento(atual);
      for (const [i, texto] of ['oi', '1', '1'].entries())
        await receberLocal.executar(entrada(texto, `s${String(i)}`));
      const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
      const assistente = vi.fn<AssistentePedido>(() =>
        Promise.resolve({
          pedidoId: pedido.id,
          revisao: pedido.revisao,
          interpretacao: {
            exigeHumano: false,
            escolhas: [
              { campo: 'quantidade', valor: '2', trecho: '2' },
              { campo: 'formato', valor: 'QT', trecho: 'QT' },
            ],
          },
        }),
      );
      await criarRecebedorMensagemAtendimento(atual, undefined, Date.now, assistente).executar(
        entrada(mensagem, 'ambiguo'),
      );
      const salvo = (await atual.listarPedidos('loja'))[0]!.pedido;
      expect(salvo.itens).toEqual(pedido.itens);
      expect(salvo.observacoes).toContain(mensagem);
      expect(await atual.executar((t) => t.obterConversa('loja', '11999999999'))).toMatchObject({
        value: { estado: 'aguardando_humano' },
      });
    },
  );
  it('reproduz a conversa, retoma após reinício e aprova sem duplicar mensagem', async () => {
    let atual = await preparar();
    for (const [i, texto] of ['oi', '1', '1', '1', 'QT', '2', '1', 'feijão separado'].entries())
      expect(
        (await criarRecebedorMensagemAtendimento(atual).executar(entrada(texto, `m${String(i)}`)))
          .ok,
      ).toBe(true);
    let pedidos = await atual.listarPedidos('loja');
    expect(pedidos[0]?.pedido.itens[0]?.observacoes).toBe('feijão separado');
    expect(pedidos[0]?.pedido.etapa).toBe('modalidade');
    atual.fechar();
    banco = undefined;
    atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
    banco = atual;
    for (const [i, texto] of [
      'finalizar',
      'retirada',
      'PIX',
      'sem observações',
      'confirmar',
    ].entries())
      await criarRecebedorMensagemAtendimento(atual).executar(entrada(texto, `n${String(i)}`));
    pedidos = await atual.listarPedidos('loja');
    const pedido = pedidos[0]!.pedido;
    expect(pedido.estado).toBe('aguardando_revisao');
    expect(
      await criarRecebedorMensagemAtendimento(atual).executar(entrada('confirmar', 'n4')),
    ).toMatchObject({ ok: true, value: 'ignorado_duplicado' });
    expect(await atual.listarPedidos('outra-loja')).toEqual([]);
    await expect(
      atual.revisarPedido('loja', { id: pedido.id, revisao: pedido.revisao - 1, acao: 'aprovar' }),
    ).rejects.toThrow();
    const aprovado = await atual.revisarPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'aprovar',
    });
    expect(aprovado.pedido.estado).toBe('aprovado');
    expect(aprovado.pedido.itens[0]?.guarnicao).toBe('Aipim frito');
  });
  it('o número 3 seleciona prato no pedido, e ATENDENTE suspende a automação', async () => {
    const atual = await preparar();
    await atual.salvarConfiguracao('loja', {
      menu: { nomeLoja: 'Teste' },
      publicacaoCardapio: {
        data: dataOperacionalAtendimento(Date.now()),
        opcoesPedidos: '',
        somenteQuentinhas: false,
        pratos: [
          prato,
          { ...prato, id: 'p2', nome: 'Frango' },
          { ...prato, id: 'p3', nome: 'Peixe' },
        ],
      },
    });
    for (const [i, texto] of ['oi', '2', 'restaurante', '3', 'atendente', '1'].entries())
      await criarRecebedorMensagemAtendimento(atual).executar(entrada(texto, `m${String(i)}`));
    expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]?.prato.nome).toBe('Peixe');
    expect(await atual.executar((t) => t.obterConversa('loja', '11999999999'))).toMatchObject({
      value: { estado: 'aguardando_humano' },
    });
    expect(await atual.reservarMensagem('loja', 'm5')).toBeUndefined();
  });
});
async function abrirPedido(atual: PersistenciaAtendimentoSqlite) {
  for (const [i, texto] of ['oi', '1'].entries())
    await criarRecebedorMensagemAtendimento(atual).executar(entrada(texto, `inicio${String(i)}`));
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
    maxConsultasDia: 1,
  });
}
describe('IA governada com SQLite real e provedor simulado', () => {
  it('interpreta nhoque com erro, dinheiro e sem troco, pergunta só o que falta e usa endereço verificado', async () => {
    const atual = await preparar();
    const nhoque = { ...prato, id: 'nhoque', nome: 'Nhoque', acompanhamentos: ['Arroz', 'Farofa'] };
    await atual.salvarConfiguracao('loja', {
      menu: { nomeLoja: 'Teste' },
      publicacaoCardapio: {
        data: dataOperacionalAtendimento(Date.now()),
        opcoesPedidos: '',
        pratos: [nhoque],
      },
    });
    await abrirPedido(atual);
    const texto =
      'Nhoque...sem farofa....substitui bata fruta..salada mista...pagamento em dinheiro...sem troco....OBDA.';
    const interpretar = vi.fn().mockResolvedValue({
      exigeHumano: false,
      escolhas: [
        { campo: 'prato', valor: '1', trecho: 'Nhoque' },
        { campo: 'guarnicao', valor: 'Batata frita', trecho: 'bata fruta' },
        { campo: 'salada', valor: 'Mista', trecho: 'mista' },
        { campo: 'observacao', valor: 'sem farofa', trecho: 'sem farofa' },
        { campo: 'pagamento', valor: 'dinheiro', trecho: 'dinheiro' },
      ],
    });
    const endereco = vi.fn().mockResolvedValue({
      endereco: 'Rua Sintética, 10',
      validaAteEmMs: Date.now() + 60000,
      sessaoCanalId: 'sessao',
    });
    const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
      assistente: criarAssistentePedidoIa(atual, { interpretar }),
      consultarEndereco: endereco,
    });
    expect((await receber.executar(entrada(texto, 'nhoque-natural'))).ok).toBe(true);
    expect(interpretar).toHaveBeenCalledOnce();
    let pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    expect(pedido).toMatchObject({
      etapa: 'quantidade',
      formaPagamento: 'dinheiro',
      troco: 'Sem troco',
      itens: [{ quantidade: null, guarnicao: 'Batata frita', salada: 'Mista' }],
    });
    expect(pedido.itens[0]!.observacoes).toBe(texto);
    expect((await receber.executar(entrada('1', 'nhoque-quantidade'))).ok).toBe(true);
    pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    expect(pedido.etapa).toBe('modalidade');
    expect((await receber.executar(entrada('entrega', 'nhoque-entrega'))).ok).toBe(true);
    expect((await atual.listarPedidos('loja', { grupo: 'conferencia' }))[0]!.pedido).toMatchObject({
      recebidoNaPrevia: true,
      endereco: 'Rua Sintética, 10',
      formaPagamento: 'dinheiro',
      troco: 'Sem troco',
    });
    expect(interpretar).toHaveBeenCalledOnce();
    expect(JSON.stringify(interpretar.mock.calls)).not.toMatch(/11999999999|Rua Sintética/);
    expect(endereco).toHaveBeenCalledOnce();
  });
  it('interpreta linguagem natural, preserva observação e não duplica após reinício/teto diário', async () => {
    let atual = await preparar();
    await abrirPedido(atual);
    const interpretar = vi.fn().mockResolvedValue({
      exigeHumano: false,
      escolhas: [
        { campo: 'prato', valor: '1', trecho: 'Bisteca Suína' },
        { campo: 'quantidade', valor: '2', trecho: 'duas' },
        { campo: 'formato', valor: 'QT', trecho: 'quentinhas' },
        { campo: 'guarnicao', valor: 'Aipim frito', trecho: 'aipim' },
        { campo: 'salada', valor: 'Verde', trecho: 'verde' },
      ],
    });
    const receber = () =>
      criarRecebedorMensagemAtendimento(
        atual,
        undefined,
        Date.now,
        criarAssistentePedidoIa(atual, { interpretar }),
      );
    const mensagem = entrada(
      'Quero duas quentinhas de Bisteca Suína com aipim e salada verde, feijão separado',
      'ia1',
    );
    expect((await receber().executar(mensagem)).ok).toBe(true);
    expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]).toMatchObject({
      quantidade: 2,
      formato: 'QT',
      salada: 'Verde',
    });
    expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]?.observacoes).toContain(
      'feijão separado',
    );
    atual.fechar();
    banco = undefined;
    atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
    banco = atual;
    await receber().executar(mensagem);
    await receber().executar(entrada('Quero salada verde', 'ia2'));
    expect(interpretar).toHaveBeenCalledTimes(1);
    expect(await atual.reservarTesteIaPedido('loja', 'teste-teto')).toBe(false);
  });
  it('restrição alimentar não consulta IA, mantém anotação e chama humano', async () => {
    const atual = await preparar();
    await abrirPedido(atual);
    const interpretar = vi.fn();
    const receber = criarRecebedorMensagemAtendimento(
      atual,
      undefined,
      Date.now,
      criarAssistentePedidoIa(atual, { interpretar }),
    );
    expect(
      (await receber.executar(entrada('Tenho alergia a leite, quero Bisteca Suína', 'alergia'))).ok,
    ).toBe(true);
    expect(interpretar).not.toHaveBeenCalled();
    expect((await atual.listarPedidos('loja'))[0]?.pedido.observacoes).toContain('alergia a leite');
    expect(await atual.executar((t) => t.obterConversa('loja', '11999999999'))).toMatchObject({
      value: { estado: 'aguardando_humano' },
    });
  });
  it('reserva reconfere retomada manual ocorrida entre preparação e chamada', async () => {
    const atual = await preparar();
    await abrirPedido(atual);
    const reservar = atual.reservarConsultaIaPedido.bind(atual);
    vi.spyOn(atual, 'reservarConsultaIaPedido').mockImplementation(async (e) => {
      await atual.executar((t) =>
        t.salvarConversa('loja', e.contatoId, {
          estado: 'aguardando_humano',
          ultimaInteracaoEmMs: e.recebidaEmMs,
        }),
      );
      await atual.retomarConversa('loja', {
        contatoId: e.contatoId,
        ultimaInteracaoEmMs: e.recebidaEmMs,
        confirmado: true,
      });
      return reservar(e);
    });
    const interpretar = vi.fn();
    await criarRecebedorMensagemAtendimento(
      atual,
      undefined,
      Date.now,
      criarAssistentePedidoIa(atual, { interpretar }),
    ).executar(entrada('Quero duas quentinhas de Bisteca Suína', 'corrida'));
    expect(interpretar).not.toHaveBeenCalled();
  });
  it('resposta IA stale não substitui a revisão atual', async () => {
    const atual = await preparar();
    await abrirPedido(atual);
    const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
    const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, async () => {
      await atual.executar((t) =>
        t.salvarPedido!('loja', '11999999999', {
          ...anterior,
          revisao: anterior.revisao + 1,
          observacoes: 'Nota da loja',
        }),
      );
      return {
        pedidoId: anterior.id,
        revisao: anterior.revisao,
        interpretacao: {
          exigeHumano: false,
          escolhas: [{ campo: 'prato', valor: '1', trecho: 'Bisteca Suína' }],
        },
      };
    });
    expect((await receber.executar(entrada('Quero Bisteca Suína', 'stale'))).ok).toBe(true);
    const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    expect(pedido.observacoes).toBe('Nota da loja');
    expect(pedido.itens).toEqual([]);
  });
  it('falha da outbox reverte pedido e evento junto, sem resposta parcial', async () => {
    const atual = await preparar();
    await abrirPedido(atual);
    const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
    const teste = new DatabaseSync(join(pasta, 'teste.sqlite'));
    teste.exec(
      "CREATE TRIGGER falha_teste BEFORE INSERT ON outbox_atendimento BEGIN SELECT RAISE(ABORT, 'falha sintética'); END;",
    );
    teste.close();
    expect(
      (await criarRecebedorMensagemAtendimento(atual).executar(entrada('1', 'rollback'))).ok,
    ).toBe(false);
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toEqual(anterior);
    expect(await atual.reservarMensagem('loja', 'rollback')).toBeUndefined();
    const conferir = new DatabaseSync(join(pasta, 'teste.sqlite'));
    expect(
      conferir.prepare("SELECT 1 FROM eventos_atendimento WHERE correlacao='rollback'").get(),
    ).toBeUndefined();
    conferir.close();
  });
  it('teste sintético consome o teto diário persistido mesmo com IA desabilitada', async () => {
    let atual = await preparar();
    await atual.salvarConfiguracaoIaPedido('loja', {
      ...configuracaoIaPedidoInicial(),
      modelo: 'gemini-sintetico',
      maxConsultasDia: 1,
    });
    expect(await atual.reservarTesteIaPedido('loja', 't1')).toBe(true);
    atual.fechar();
    banco = undefined;
    atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
    banco = atual;
    expect(await atual.reservarTesteIaPedido('loja', 't2')).toBe(false);
  });
  it('retomar bot após confirmação não altera nem duplica pedido em revisão', async () => {
    const atual = await preparar();
    for (const [i, texto] of [
      'oi',
      '1',
      '1',
      '1',
      'QT',
      '1',
      '1',
      'sem observações',
      'finalizar',
      'retirada',
      'Dinheiro',
      'sem observações',
      'confirmar',
    ].entries())
      expect(
        (await criarRecebedorMensagemAtendimento(atual).executar(entrada(texto, `c${String(i)}`)))
          .ok,
      ).toBe(true);
    const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
    await atual.executar((t) =>
      t.salvarConversa('loja', '11999999999', {
        estado: 'aguardando_humano',
        ultimaInteracaoEmMs: Date.now(),
      }),
    );
    const conversa = (await atual.listarConversasSuspensas('loja'))[0]!;
    await atual.retomarConversa('loja', {
      contatoId: conversa.contatoId,
      ultimaInteracaoEmMs: conversa.ultimaInteracaoEmMs,
      confirmado: true,
    });
    const mensagem = { ...entrada('oi', 'retomada'), recebidaEmMs: Date.now() + 100 };
    expect((await criarRecebedorMensagemAtendimento(atual).executar(mensagem)).ok).toBe(true);
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toEqual(anterior);
    expect(await atual.listarPedidos('loja')).toHaveLength(1);
  });
  it('resumo longo preserva todas as escolhas e encaminha humano sem rollback', async () => {
    const atual = await preparar();
    await abrirPedido(atual);
    const pratoGrande = {
      ...prato,
      acompanhamentos: Array.from({ length: 10 }, (_v, n) => `${String(n)}${'a'.repeat(79)}`),
    };
    await atual.salvarConfiguracao('loja', {
      menu: { nomeLoja: 'Loja' },
      publicacaoCardapio: {
        data: dataOperacionalAtendimento(Date.now()),
        opcoesPedidos: '',
        somenteQuentinhas: false,
        pratos: [pratoGrande],
      },
    });
    const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
    await atual.executar((t) =>
      t.salvarPedido!('loja', '11999999999', {
        ...anterior,
        revisao: 1,
        etapa: 'confirmacao',
        modalidade: 'retirada',
        itens: Array.from({ length: 8 }, () => ({
          prato: pratoGrande,
          quantidade: 1,
          formato: 'QT',
          guarnicao: 'Aipim frito',
          salada: 'Verde',
          observacoes: 'Feijão separado',
        })),
      }),
    );
    expect(
      (await criarRecebedorMensagemAtendimento(atual).executar(entrada('resumo', 'longo'))).ok,
    ).toBe(true);
    expect((await atual.listarPedidos('loja'))[0]?.pedido.itens).toHaveLength(8);
    expect(await atual.executar((t) => t.obterConversa('loja', '11999999999'))).toMatchObject({
      value: { estado: 'aguardando_humano' },
    });
    expect((await atual.reservarMensagem('loja', 'longo'))?.conteudo).toMatchObject({
      tipo: 'texto',
      texto: expect.stringContaining('preservadas'),
    });
  });
});
