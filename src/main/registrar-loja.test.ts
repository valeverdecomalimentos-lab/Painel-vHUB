import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  criarPerfilLoja,
  PERFIL_LOJA_OBTER,
  PERFIL_LOJA_SALVAR,
  PERFIL_LOJA_IMPORTAR_LOGO,
  CARDAPIO_IMPRIMIR,
  IMPRESSORAS_LISTAR,
} from '@contracts/perfil-loja';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { registrarPerfilLoja } from './registrar-perfil-loja';
import { registrarImpressaoCardapio, imprimirDocumento } from './registrar-impressao-cardapio';
import { registrarPedidosAtendimento } from './registrar-pedidos-atendimento';
import { PEDIDO_REVISAR, PEDIDO_IMPRIMIR, PEDIDOS_LISTAR } from '@contracts/pedidos-atendimento';
import { PEDIDO_EDITAR } from '@contracts/gestao-pedidos-atendimento';
import { PEDIDO_PREVIA } from '@contracts/previa-pedido';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';

const cenario = vi.hoisted(() => ({
  handlers: new Map<string, (evento?: unknown, valor?: unknown) => Promise<unknown>>(),
  dialogo: vi.fn(),
  ativo: vi.fn(),
  loja: 'a',
  callback: null as null | ((sucesso: boolean, motivo: string) => void),
  janelas: [] as { documento: string; opcoes: unknown; finalizada: boolean; fechar: () => void }[],
  pai: {},
  impressoras: vi.fn<() => Promise<{ name: string; displayName: string }[]>>(),
  carregar: vi.fn<() => Promise<void>>(),
}));
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  return {
    ipcMain: {
      handle: (canal: string, acao: (evento?: unknown, valor?: unknown) => Promise<unknown>) => {
        cenario.handlers.set(canal, acao);
      },
    },
    dialog: { showOpenDialog: cenario.dialogo },
    BrowserWindow: class extends EventEmitter {
      static fromWebContents(): object | null {
        return cenario.pai;
      }
      readonly estado = {
        documento: '',
        opcoes: undefined as unknown,
        finalizada: false,
        fechar: () => {
          this.destroy();
        },
      };
      readonly webContents = {
        setWindowOpenHandler: vi.fn(),
        on: vi.fn(),
        getPrintersAsync: cenario.impressoras,
        print: (opcoes: unknown, callback: (sucesso: boolean, motivo: string) => void) => {
          this.estado.opcoes = opcoes;
          cenario.callback = callback;
        },
      };
      constructor() {
        super();
        cenario.janelas.push(this.estado);
      }
      loadURL(url: string): Promise<void> {
        this.estado.documento = decodeURIComponent(url.slice(url.indexOf(',') + 1));
        return cenario.carregar();
      }
      isDestroyed(): boolean {
        return this.estado.finalizada;
      }
      destroy(): void {
        this.estado.finalizada = true;
        this.emit('closed');
      }
    },
  };
});
let pasta: string;
let persistencia: PersistenciaAtendimentoSqlite;
const frame = {};
const evento = { sender: { mainFrame: frame }, senderFrame: frame };

beforeEach(async () => {
  vi.clearAllMocks();
  cenario.handlers.clear();
  cenario.janelas.length = 0;
  cenario.callback = null;
  cenario.pai = {
    isDestroyed: () => false,
    webContents: { getPrintersAsync: cenario.impressoras },
  };
  cenario.impressoras
    .mockReset()
    .mockResolvedValue([{ name: 'FILA_INTERNA', displayName: 'Impressora da cozinha' }]);
  cenario.carregar.mockReset().mockResolvedValue();
  cenario.loja = 'a';
  cenario.dialogo.mockResolvedValue({ canceled: true, filePaths: [] });
  pasta = await mkdtemp(join(tmpdir(), 'vhub-ipc-loja-'));
  persistencia = new PersistenciaAtendimentoSqlite(join(pasta, 'atendimento.sqlite'));
  const contexto = {
    lojaAtiva: () => Promise.resolve(cenario.loja),
    validarAtivo: cenario.ativo,
    diretorioUsuario: pasta,
  };
  registrarPerfilLoja(persistencia, contexto);
  registrarImpressaoCardapio(persistencia, contexto);
  registrarPedidosAtendimento(persistencia, contexto);
});
afterEach(async () => {
  vi.useRealTimers();
  persistencia.fechar();
  await rm(pasta, { recursive: true, force: true });
});
async function invocar(canal: string, valor?: unknown, origem: unknown = evento): Promise<unknown> {
  const handler = cenario.handlers.get(canal);
  if (!handler) throw new Error('Handler ausente.');
  return handler(origem, valor);
}
it.each([true, false])(
  'comanda recebida avisa produção somente após sucesso da impressão=%s',
  async (sucesso) => {
    const enviar = vi
      .fn<(_loja: string, _correlacao: string) => Promise<void>>()
      .mockResolvedValue();
    registrarPedidosAtendimento(persistencia, {
      lojaAtiva: () => Promise.resolve('a'),
      validarAtivo: cenario.ativo,
      diretorioUsuario: pasta,
      sessaoWhatsapp: () => 'sessao:teste',
      enviarAvisoProducao: enviar,
    });
    const prato = {
      id: 'frango',
      nome: 'Frango sintético',
      publicado: true,
      acompanhamentos: ['Arroz'],
      incluiGuarnicao: false,
      opcoesGuarnicao: [],
      opcoesSalada: ['Verde'],
    };
    const pedido = {
      ...criarPedidoAssistido('recebido', dataOperacionalAtendimento(Date.now()), Date.now()),
      recebidoNaPrevia: true as const,
      estado: 'aguardando_revisao' as const,
      etapa: 'confirmacao' as const,
      modalidade: 'retirada' as const,
      formaPagamento: 'pix' as const,
      itens: [
        { prato, quantidade: 1, formato: 'QT', guarnicao: null, salada: 'Verde', observacoes: '' },
      ],
    };
    expect(
      (await persistencia.executar((t) => t.salvarPedido!('a', '5511999999999', pedido))).ok,
    ).toBe(true);
    const resultado = invocar(PEDIDO_IMPRIMIR, {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'recebido',
    });
    await vi.waitFor(() => {
      expect(cenario.callback).not.toBeNull();
    });
    expect(enviar).not.toHaveBeenCalled();
    cenario.callback?.(sucesso, sucesso ? '' : 'Print job canceled');
    expect(await resultado).toMatchObject({
      ok: true,
      valor: { estado: sucesso ? 'enviada_impressora' : 'cancelada' },
    });
    expect(enviar).toHaveBeenCalledTimes(sucesso ? 1 : 0);
    expect(
      (await persistencia.obterPedido('a', pedido.id))?.pedido.producaoEmMs !== undefined,
    ).toBe(sucesso);
  },
);
async function publicar(): Promise<void> {
  await persistencia.salvarConfiguracao('a', {
    menu: { nomeLoja: 'Loja Teste' },
    publicacaoCardapio: { data: dataOperacionalAtendimento(Date.now()), opcoesPedidos: '' },
    cardapioTexto: 'Bom dia!',
  });
}
describe('IPC da identidade com perfil isolado', () => {
  it('lista somente metadados por janela principal e salva/troca/limpa sem imprimir', async () => {
    expect(await invocar(IMPRESSORAS_LISTAR)).toEqual({
      ok: true,
      valor: [{ nome: 'FILA_INTERNA', nomeExibido: 'Impressora da cozinha' }],
    });
    expect(
      await invocar(IMPRESSORAS_LISTAR, undefined, { ...evento, senderFrame: {} }),
    ).toMatchObject({ ok: false });
    expect(
      await invocar(PERFIL_LOJA_SALVAR, { ...criarPerfilLoja(), impressoraNome: 'FILA_INTERNA' }),
    ).toMatchObject({ ok: true });
    expect((await persistencia.obterPerfilLoja('a')).impressoraNome).toBe('FILA_INTERNA');
    cenario.impressoras.mockResolvedValue([{ name: 'OUTRA_FILA', displayName: 'Outra' }]);
    expect(
      await invocar(PERFIL_LOJA_SALVAR, { ...criarPerfilLoja(), impressoraNome: 'OUTRA_FILA' }),
    ).toMatchObject({ ok: true });
    expect(await invocar(PERFIL_LOJA_SALVAR, criarPerfilLoja())).toMatchObject({ ok: true });
    expect((await persistencia.obterPerfilLoja('a')).impressoraNome).toBeNull();
    expect(cenario.janelas).toHaveLength(0);
  });
  it('recusa nome exibido/inexistente/iframe e mantém impressora anterior após falha', async () => {
    await persistencia.salvarPerfilLoja('a', { ...criarPerfilLoja(), impressoraNome: 'ANTERIOR' });
    for (const impressoraNome of ['Impressora da cozinha', 'INEXISTENTE']) {
      expect(
        await invocar(PERFIL_LOJA_SALVAR, { ...criarPerfilLoja(), impressoraNome }),
      ).toMatchObject({
        ok: false,
        erro: { mensagem: expect.stringContaining('impressora salva') },
      });
    }
    expect(
      await invocar(
        PERFIL_LOJA_SALVAR,
        { ...criarPerfilLoja(), impressoraNome: 'FILA_INTERNA' },
        { ...evento, senderFrame: {} },
      ),
    ).toMatchObject({ ok: false });
    cenario.impressoras.mockRejectedValue(new Error('driver privado sintético'));
    expect(JSON.stringify(await invocar(IMPRESSORAS_LISTAR))).not.toContain('driver privado');
    expect((await persistencia.obterPerfilLoja('a')).impressoraNome).toBe('ANTERIOR');
    expect(
      await invocar(PERFIL_LOJA_SALVAR, {
        ...criarPerfilLoja('Nome novo'),
        impressoraNome: 'ANTERIOR',
      }),
    ).toMatchObject({ ok: true });
  });
  it('salva e lê a loja ativa sem habilitar atendimento', async () => {
    expect(await invocar(PERFIL_LOJA_SALVAR, criarPerfilLoja('Loja Teste'))).toMatchObject({
      ok: true,
      valor: { perfil: { nomeLoja: 'Loja Teste' } },
    });
    expect(await invocar(PERFIL_LOJA_OBTER)).toMatchObject({
      ok: true,
      valor: { logoPreviewDataUrl: null },
    });
    expect(await persistencia.executar((t) => t.obterConfiguracao('a'))).toMatchObject({
      ok: true,
      value: undefined,
    });
    cenario.loja = 'b';
    expect(await invocar(PERFIL_LOJA_OBTER)).toMatchObject({
      ok: true,
      valor: { perfil: { nomeLoja: 'vHUB' } },
    });
  });
  it('cancelar picker não altera perfil; logo importada pertence apenas à loja ativa', async () => {
    expect(await invocar(PERFIL_LOJA_IMPORTAR_LOGO)).toEqual({ ok: true, valor: null });
    const caminho = join(pasta, 'logo.png');
    await writeFile(caminho, Buffer.from('89504e470d0a1a0a00000000', 'hex'));
    cenario.dialogo.mockResolvedValueOnce({ canceled: false, filePaths: [caminho] });
    const r = (await invocar(PERFIL_LOJA_IMPORTAR_LOGO)) as {
      ok: boolean;
      valor: { arquivoId: string; nomeArquivo: string };
    };
    expect(r.ok).toBe(true);
    const perfil = {
      ...criarPerfilLoja(),
      logo: { arquivoId: r.valor.arquivoId, nomeArquivo: r.valor.nomeArquivo },
    };
    expect(await invocar(PERFIL_LOJA_SALVAR, perfil)).toMatchObject({ ok: true });
    cenario.loja = 'b';
    expect(await invocar(PERFIL_LOJA_SALVAR, perfil)).toMatchObject({ ok: false });
  });
  it('perfil continua editável se arquivo da logo sumir', async () => {
    await persistencia.salvarPerfilLoja('a', {
      ...criarPerfilLoja(),
      logo: { arquivoId: '123e4567-e89b-12d3-a456-426614174000.png', nomeArquivo: 'logo.png' },
    });
    expect(await invocar(PERFIL_LOJA_OBTER)).toMatchObject({
      ok: true,
      valor: { logoPreviewDataUrl: null },
    });
    expect(await invocar(PERFIL_LOJA_SALVAR, criarPerfilLoja())).toMatchObject({ ok: true });
  });
  it('recusa campos extras e operações durante encerramento sem expor entradas', async () => {
    expect(
      await invocar(PERFIL_LOJA_SALVAR, { ...criarPerfilLoja(), lojaId: 'outra' }),
    ).toMatchObject({ ok: false });
    cenario.ativo.mockImplementationOnce(() => {
      throw new Error('segredo-teste');
    });
    expect(JSON.stringify(await invocar(PERFIL_LOJA_OBTER))).not.toContain('segredo-teste');
  });
});
describe('impressão manual com impressora simulada', () => {
  it.each(['revisao', 'conclusao'])(
    'comanda reconfere %s do pedido depois de consultar a impressora',
    async (caso) => {
      await persistencia.salvarPerfilLoja('a', {
        ...criarPerfilLoja(),
        impressoraNome: 'FILA_INTERNA',
      });
      const pedido = {
        ...criarPedidoAssistido(
          'pedido-sintetico',
          dataOperacionalAtendimento(Date.now()),
          Date.now(),
        ),
        setor: 'hortifruti' as const,
        listaHortifruti: 'Banana: 2 kg',
        estado: 'aprovado' as const,
        etapa: 'confirmacao' as const,
        modalidade: 'retirada' as const,
        formaPagamento: 'pix' as const,
      };
      await persistencia.executar((t) => t.salvarPedido!('a', '5511999999999', pedido));
      let liberar!: (lista: { name: string; displayName: string }[]) => void;
      cenario.impressoras.mockReturnValueOnce(
        new Promise((resolve) => {
          liberar = resolve;
        }),
      );
      const resultado = invocar(PEDIDO_IMPRIMIR, {
        id: pedido.id,
        revisao: pedido.revisao,
        acao: 'aprovado',
      });
      await vi.waitFor(() => {
        expect(cenario.impressoras).toHaveBeenCalledOnce();
      });
      if (caso === 'revisao')
        await persistencia.executar((t) =>
          t.salvarPedido!('a', '5511999999999', { ...pedido, revisao: 1 }),
        );
      else await persistencia.revisarPedido('a', { id: pedido.id, revisao: 0, acao: 'concluir' });
      liberar([{ name: 'FILA_INTERNA', displayName: 'Cozinha' }]);
      expect(await resultado).toMatchObject({ ok: false });
      expect(cenario.callback).toBeNull();
      expect(cenario.janelas[0]?.finalizada).toBe(true);
    },
  );
  it('cardápio usa fila interna salva, sem diálogo nem alterar padrão do Windows', async () => {
    await publicar();
    await persistencia.salvarPerfilLoja('a', {
      ...criarPerfilLoja(),
      impressoraNome: 'FILA_INTERNA',
    });
    const resultado = invocar(CARDAPIO_IMPRIMIR);
    await vi.waitFor(() => {
      expect(cenario.callback).not.toBeNull();
    });
    expect(cenario.janelas[0]?.opcoes).toMatchObject({
      silent: true,
      deviceName: 'FILA_INTERNA',
      copies: 1,
    });
    cenario.callback?.(true, '');
    expect(await resultado).toMatchObject({ ok: true, valor: { estado: 'enviada_impressora' } });
  });
  it.each(['ausente', 'driver', 'removida_no_preparo'])(
    'impressora %s não dispara fallback ou retry',
    async (caso) => {
      await publicar();
      await persistencia.salvarPerfilLoja('a', {
        ...criarPerfilLoja(),
        impressoraNome: 'FILA_INTERNA',
      });
      if (caso === 'ausente') cenario.impressoras.mockResolvedValue([]);
      if (caso === 'driver') cenario.impressoras.mockRejectedValue(new Error('erro privado'));
      if (caso === 'removida_no_preparo')
        cenario.carregar.mockImplementationOnce(() => {
          cenario.impressoras.mockResolvedValue([]);
          return Promise.resolve();
        });
      expect(await invocar(CARDAPIO_IMPRIMIR)).toMatchObject({
        ok: false,
        erro: { mensagem: expect.stringContaining('Perfil da loja') },
      });
      expect(cenario.callback).toBeNull();
      expect(cenario.janelas).toHaveLength(1);
      expect(cenario.janelas[0]?.finalizada).toBe(true);
      expect((await persistencia.obterPerfilLoja('a')).impressoraNome).toBe('FILA_INTERNA');
    },
  );
  it('consulta de impressora sem retorno termina sem envio ou nova tentativa', async () => {
    await publicar();
    await persistencia.salvarPerfilLoja('a', {
      ...criarPerfilLoja(),
      impressoraNome: 'FILA_INTERNA',
    });
    vi.useFakeTimers();
    cenario.impressoras.mockReturnValue(new Promise(() => undefined));
    const resultado = invocar(CARDAPIO_IMPRIMIR);
    await vi.waitFor(() => {
      expect(cenario.impressoras).toHaveBeenCalledOnce();
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(await resultado).toMatchObject({ ok: false });
    expect(cenario.callback).toBeNull();
    expect(cenario.janelas).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
  it.each(['impressora', 'loja', 'encerramento', 'publicacao', 'vencimento'])(
    'reconfere %s após enumeração, sem enviar documento obsoleto',
    async (caso) => {
      await publicar();
      await persistencia.salvarPerfilLoja('a', {
        ...criarPerfilLoja(),
        impressoraNome: 'FILA_INTERNA',
      });
      let liberar!: (lista: { name: string; displayName: string }[]) => void;
      cenario.impressoras.mockReturnValueOnce(
        new Promise((resolve) => {
          liberar = resolve;
        }),
      );
      const resultado = invocar(CARDAPIO_IMPRIMIR);
      await vi.waitFor(() => {
        expect(cenario.impressoras).toHaveBeenCalledOnce();
      });
      if (caso === 'impressora')
        await persistencia.salvarPerfilLoja('a', { ...criarPerfilLoja(), impressoraNome: 'OUTRA' });
      if (caso === 'loja') cenario.loja = 'b';
      if (caso === 'encerramento')
        cenario.ativo.mockImplementation(() => {
          throw new Error('encerrando');
        });
      if (caso === 'publicacao')
        await persistencia.salvarConfiguracao('a', {
          menu: { nomeLoja: 'Loja Teste' },
          cardapioTexto: 'Outro cardápio',
        });
      if (caso === 'vencimento') {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(Date.now() + 86400000);
      }
      liberar([{ name: 'FILA_INTERNA', displayName: 'Impressora da cozinha' }]);
      expect(await resultado).toMatchObject({ ok: false });
      cenario.ativo.mockReset();
      expect(cenario.callback).toBeNull();
      expect(cenario.janelas[0]?.finalizada).toBe(true);
    },
  );
  it('modo diálogo também reconfere loja após carregar documento', async () => {
    await publicar();
    cenario.carregar.mockImplementationOnce(() => {
      cenario.loja = 'b';
      return Promise.resolve();
    });
    expect(await invocar(CARDAPIO_IMPRIMIR)).toMatchObject({ ok: false });
    expect(cenario.callback).toBeNull();
  });
  it('recusa cardápio ausente, antigo, futuro ou janela não confiável antes de criar impressão', async () => {
    expect(await invocar(CARDAPIO_IMPRIMIR)).toMatchObject({ ok: false });
    for (const data of ['2020-01-01', '2099-01-01']) {
      await persistencia.salvarConfiguracao('a', {
        menu: { nomeLoja: 'Loja' },
        publicacaoCardapio: { data, opcoesPedidos: '' },
      });
      expect(await invocar(CARDAPIO_IMPRIMIR)).toMatchObject({ ok: false });
    }
    await publicar();
    expect(
      await invocar(CARDAPIO_IMPRIMIR, undefined, { ...evento, senderFrame: {} }),
    ).toMatchObject({ ok: false });
    expect(cenario.janelas).toHaveLength(0);
  });
  it('imprime somente snapshot salvo, usa diálogo e impede operação simultânea', async () => {
    await publicar();
    await persistencia.salvarPerfilLoja('a', {
      ...criarPerfilLoja('Minha loja'),
      telefone: '11999999999',
    });
    const primeira = invocar(CARDAPIO_IMPRIMIR, '<script>renderer não fornece HTML</script>');
    await vi.waitFor(() => {
      expect(cenario.callback).not.toBeNull();
    });
    await expect(imprimirDocumento('pedido', '80mm', cenario.pai as never)).rejects.toThrow(
      'andamento',
    );
    expect(await invocar(CARDAPIO_IMPRIMIR)).toMatchObject({ ok: false });
    expect(cenario.janelas[0]?.opcoes).toMatchObject({
      silent: false,
      copies: 1,
      pageSize: { width: 80000 },
    });
    expect(cenario.janelas[0]?.documento).toContain('Minha loja');
    expect(cenario.janelas[0]?.documento).not.toContain('renderer não fornece HTML');
    cenario.callback?.(true, '');
    expect(await primeira).toEqual({ ok: true, valor: { estado: 'enviada_impressora' } });
    expect(cenario.janelas[0]?.finalizada).toBe(true);
  });
  it.each([
    ['Print job canceled', true],
    ['falha interna', false],
  ])('trata cancelamento e falha sem repetir saída', async (motivo, ok) => {
    await publicar();
    const resultado = invocar(CARDAPIO_IMPRIMIR);
    await vi.waitFor(() => {
      expect(cenario.callback).not.toBeNull();
    });
    cenario.callback?.(false, motivo);
    expect(await resultado).toMatchObject({ ok });
    expect(cenario.janelas).toHaveLength(1);
    expect(cenario.janelas[0]?.finalizada).toBe(true);
  });
  it('fechamento da janela torna resultado indeterminado e não reimprime', async () => {
    await publicar();
    const resultado = invocar(CARDAPIO_IMPRIMIR);
    await vi.waitFor(() => {
      expect(cenario.callback).not.toBeNull();
    });
    cenario.janelas[0]?.fechar();
    expect(await resultado).toMatchObject({ ok: false });
    expect(cenario.janelas).toHaveLength(1);
  });
  it('callback ausente expira sem reenvio automático', async () => {
    await publicar();
    vi.useFakeTimers();
    const resultado = invocar(CARDAPIO_IMPRIMIR);
    await vi.waitFor(() => {
      expect(cenario.callback).not.toBeNull();
    });
    await vi.advanceTimersByTimeAsync(90000);
    expect(await resultado).toMatchObject({ ok: false });
    expect(cenario.janelas[0]?.finalizada).toBe(true);
    expect(cenario.janelas).toHaveLength(1);
  });
  it.each([false, true])(
    'comanda exige aprovação e revisão corrente, liberação manual=%s',
    async (manual) => {
      await persistencia.salvarPerfilLoja('a', {
        ...criarPerfilLoja(),
        impressoraNome: 'FILA_INTERNA',
      });
      const prato = {
        id: 'p',
        nome: 'Bisteca',
        publicado: true,
        acompanhamentos: ['Arroz', 'Feijão'],
        incluiGuarnicao: false,
        opcoesGuarnicao: [],
        opcoesSalada: ['Verde'],
      };
      const data = dataOperacionalAtendimento(Date.now());
      await persistencia.salvarConfiguracao('a', {
        menu: { nomeLoja: 'Loja' },
        publicacaoCardapio: { data, opcoesPedidos: '', pratos: [prato] },
      });
      const pedido = {
        ...criarPedidoAssistido('pedido-teste', data, Date.now()),
        estado: manual ? ('rascunho' as const) : ('aguardando_revisao' as const),
        etapa: 'confirmacao' as const,
        modalidade: manual ? null : ('retirada' as const),
        formaPagamento: manual ? null : ('pix' as const),
        itens: [
          {
            prato,
            quantidade: 1,
            formato: 'QT',
            guarnicao: null,
            salada: 'Verde',
            observacoes: 'feijão separado',
          },
        ],
      };
      await persistencia.executar((t) => t.salvarPedido!('a', '11999999999', pedido));
      expect(
        await invocar(PEDIDO_IMPRIMIR, { id: pedido.id, revisao: 0, acao: 'aprovado' }),
      ).toMatchObject({ ok: false });
      expect(await invocar(PEDIDO_PREVIA, { id: pedido.id, revisao: 0 })).toMatchObject(
        manual ? { ok: true, valor: { formato: '80mm' } } : { ok: false },
      );
      expect(
        await invocar(PEDIDO_REVISAR, { id: pedido.id, revisao: 0, acao: 'aprovar' }),
      ).toMatchObject({ ok: true, valor: { pedido: { estado: 'aprovado', revisao: 1 } } });
      expect(
        await invocar(PEDIDO_IMPRIMIR, { id: pedido.id, revisao: 0, acao: 'aprovado' }),
      ).toMatchObject({ ok: false });
      cenario.loja = 'b';
      expect(
        await invocar(PEDIDO_IMPRIMIR, { id: pedido.id, revisao: 1, acao: 'aprovado' }),
      ).toMatchObject({ ok: false });
      cenario.loja = 'a';
      const previa = (await invocar(PEDIDO_PREVIA, { id: pedido.id, revisao: 1 })) as {
        ok: boolean;
        valor: { html: string; formato: string };
      };
      expect(previa).toMatchObject({ ok: true, valor: { formato: '80mm' } });
      expect(previa.valor.html).not.toContain(pedido.id);
      expect(previa.valor.html).toContain('<strong>WhatsApp</strong>11999999999');
      if (manual) {
        expect(previa.valor.html).toContain('LIBERADO MANUALMENTE PELA LOJA');
        expect(previa.valor.html).toContain('Não informada');
      }
      expect(cenario.janelas).toHaveLength(0);
      expect(await invocar(PEDIDO_PREVIA, { id: pedido.id, revisao: 0 })).toMatchObject({
        ok: false,
      });
      const impressao = invocar(PEDIDO_IMPRIMIR, { id: pedido.id, revisao: 1, acao: 'aprovado' });
      await vi.waitFor(() => {
        expect(cenario.callback).not.toBeNull();
      });
      expect(cenario.janelas[0]?.documento).toContain('feijão separado');
      expect(cenario.janelas[0]?.documento).toContain('COMANDA · COZINHA');
      expect(cenario.janelas[0]?.opcoes).toMatchObject({
        silent: true,
        deviceName: 'FILA_INTERNA',
        copies: 1,
      });
      expect(cenario.janelas[0]?.documento).toBe(previa.valor.html);
      expect(
        await invocar(PEDIDO_REVISAR, { id: pedido.id, revisao: 1, acao: 'concluir' }),
      ).toMatchObject({ ok: false });
      expect(
        await invocar(PEDIDO_EDITAR, {
          id: pedido.id,
          revisao: 1,
          confirmado: true,
          motivo: 'Cliente corrigiu',
          alteracoes: {
            itens: pedido.itens,
            modalidade: 'retirada',
            endereco: '',
            observacoes: 'Correção',
          },
        }),
      ).toMatchObject({ ok: false });
      expect(await invocar(CARDAPIO_IMPRIMIR)).toMatchObject({ ok: false });
      cenario.callback?.(false, 'Print job canceled');
      expect(await impressao).toEqual({ ok: true, valor: { estado: 'cancelada' } });
      expect(cenario.janelas).toHaveLength(1);
    },
  );
});

it('IPC conjunto reconfere loja/pausa e rejeita retomada em impressão, sem efeito parcial', async () => {
  await publicar();
  const pausa = Date.now() - 1000;
  const contatoId = '123456789@lid';
  const pedido = {
    ...criarPedidoAssistido('conjunto', dataOperacionalAtendimento(Date.now()), Date.now()),
    setor: 'hortifruti' as const,
    listaHortifruti: 'Banana: 1 kg',
    estado: 'aguardando_revisao' as const,
    etapa: 'confirmacao' as const,
    modalidade: 'retirada' as const,
    formaPagamento: 'pix' as const,
  };
  await persistencia.executar(async (t) => {
    await t.salvarPedido!('a', contatoId, pedido);
    await t.salvarConversa('a', contatoId, {
      estado: 'aguardando_humano',
      ultimaInteracaoEmMs: pausa,
    });
  });
  expect(await invocar(PEDIDOS_LISTAR, { grupo: 'abertos' })).toMatchObject({
    ok: true,
    valor: [{ conversaSuspensa: { ultimaInteracaoEmMs: pausa } }],
  });
  const entrada = {
    id: pedido.id,
    revisao: 0,
    acao: 'cancelar',
    retomadaBot: { contatoId, ultimaInteracaoEmMs: pausa, confirmado: true },
  };
  expect(await invocar(PEDIDO_IMPRIMIR, entrada)).toMatchObject({ ok: false });
  expect(
    await invocar(PEDIDO_REVISAR, {
      ...entrada,
      retomadaBot: { ...entrada.retomadaBot, ultimaInteracaoEmMs: pausa - 1 },
    }),
  ).toMatchObject({ ok: false });
  cenario.loja = 'b';
  expect(await invocar(PEDIDO_REVISAR, entrada)).toMatchObject({ ok: false });
  cenario.loja = 'a';
  expect((await persistencia.obterPedido('a', pedido.id))?.pedido.revisao).toBe(0);
  expect(await invocar(PEDIDO_REVISAR, entrada)).toMatchObject({
    ok: true,
    valor: { pedido: { estado: 'cancelado', revisao: 1 } },
  });
  expect(await persistencia.listarConversasSuspensas('a')).toEqual([]);
  expect(await persistencia.historicoPedido('a', pedido.id)).toHaveLength(2);
  expect(cenario.janelas).toHaveLength(0);
});
