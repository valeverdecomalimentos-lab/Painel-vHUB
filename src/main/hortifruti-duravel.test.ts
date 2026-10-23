import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import type { EventoMensagemRecebida } from '@contracts/index';
import type { ConsultaCatalogoAtendimento } from '@contracts/catalogo-atendimento';
import type { AssistentePedido } from '@application/atendimento/interpretar-pedido-ia';
import type { ConsultaEnderecoPedido } from '@contracts/endereco-pedido';
import { criarDocumentoPedido } from '@infrastructure/impressao/documento-pedido';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';

const contato = '987654321@lid';
let pasta = '';
let banco: PersistenciaAtendimentoSqlite | undefined;
afterEach(async () => {
  banco?.fechar();
  banco = undefined;
  if (pasta) await rm(pasta, { recursive: true, force: true });
  pasta = '';
});
async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-hortifruti-pedido-'));
  const atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: { menu: { nomeLoja: 'Sintética' } },
    },
  ]);
  banco = atual;
  return atual;
}
function entrada(texto: string, correlacao: string): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: contato,
    correlacao,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto },
  };
}
function fonte() {
  return vi.fn<ConsultaCatalogoAtendimento>(() =>
    Promise.resolve({ nomes: ['Banana'], validaAteEmMs: Date.now() + 3600000 }),
  );
}
async function escolherHortifruti(receber: ReturnType<typeof criarRecebedorMensagemAtendimento>) {
  for (const [i, mensagem] of ['oi', '2', '2'].entries())
    expect((await receber.executar(entrada(mensagem, `inicio${String(i)}`))).ok).toBe(true);
}
it('menu 2 pergunta setor, consulta catálogo sem consumir lista e permite aprovação/edição após reinício sem cardápio', async () => {
  let atual = await preparar();
  const consultarCatalogo = fonte();
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarCatalogo,
  });
  await receber.executar(entrada('oi', 'oi'));
  await receber.executar(entrada('2', 'setor'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'setor',
    setor: 'a_definir',
  });
  const perguntaSetor = await atual.reservarMensagem('loja', 'setor');
  expect(perguntaSetor?.conteudo).toMatchObject({ texto: expect.stringContaining('Hortifruti') });
  await atual.concluirMensagem(perguntaSetor!.idempotencia, { estado: 'enviada' });
  await receber.executar(entrada('2', 'hortifruti'));
  await receber.executar(entrada('Banana: 2 kg', 'banana'));
  const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
  await receber.executar(entrada('tem banana?', 'consulta'));
  expect(consultarCatalogo).toHaveBeenCalledExactlyOnceWith({ lojaId: 'loja', termo: 'banana' });
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toEqual(anterior);
  const resposta = await atual.reservarMensagem('loja', 'consulta');
  expect(resposta).toMatchObject({
    validaAteEmMs: expect.any(Number),
    conteudo: { texto: expect.stringContaining('conferir se temos hoje') },
  });
  await atual.concluirMensagem(resposta!.idempotencia, { estado: 'enviada' });
  for (const [i, mensagem] of ['Abacaxi: 1 un', 'retirada', 'PIX'].entries())
    expect((await receber.executar(entrada(mensagem, `fim${String(i)}`))).ok).toBe(true);
  const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(pedido).toMatchObject({
    estado: 'aguardando_revisao',
    listaHortifruti: 'Banana: 2 kg\nAbacaxi: 1 un',
    formaPagamento: 'pix',
  });
  atual.fechar();
  banco = undefined;
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  banco = atual;
  const aprovado = await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: pedido.revisao,
    acao: 'aprovar',
  });
  const html = criarDocumentoPedido(
    criarPerfilLoja(),
    aprovado.pedido,
    {
      nome: 'Cliente Sintético',
      telefone: '5511999999999',
    },
    null,
  );
  expect(html).toContain('Banana: 2 kg\nAbacaxi: 1 un');
  expect(html).toContain('PIX');
  expect(html).not.toContain('Guarnição');
  const editado = await atual.editarPedido('loja', {
    id: pedido.id,
    revisao: aprovado.pedido.revisao,
    confirmado: true,
    motivo: 'Cliente mudou quantidade',
    alteracoes: {
      setor: 'hortifruti',
      listaHortifruti: 'Banana: 1 kg\nAbacaxi: 1 un',
      itens: [],
      modalidade: 'retirada',
      endereco: '',
      formaPagamento: 'pix',
      observacoes: '',
    },
  });
  expect(editado.pedido.estado).toBe('aguardando_revisao');
  const revisado = await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: editado.pedido.revisao,
    acao: 'aprovar',
  });
  await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: revisado.pedido.revisao,
    acao: 'concluir',
  });
  expect(await atual.listarPedidos('loja', { grupo: 'abertos' })).toHaveLength(0);
  expect(await atual.listarPedidos('loja', { grupo: 'concluidos' })).toHaveLength(1);
  expect((await atual.historicoPedido('loja', pedido.id)).map((m) => m.acao)).toContain('editar');
});
it('erro do catálogo usa diagnóstico fixo; pedido/lista e dados privados não aparecem no aviso', async () => {
  const atual = await preparar();
  const consultarCatalogo = fonte().mockRejectedValue(new Error('segredo sintético'));
  const registrarFalhaProduto = vi.fn();
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarCatalogo,
    registrarFalhaProduto,
  });
  await escolherHortifruti(receber);
  await receber.executar(entrada('tem banana?', 'erro'));
  expect(registrarFalhaProduto).toHaveBeenCalledExactlyOnceWith('CONSULTA_PRODUTO_INDISPONIVEL');
  const resposta = await atual.reservarMensagem('loja', 'erro');
  expect(resposta?.conteudo).toMatchObject({
    texto: expect.stringContaining('Não consegui conferir esse produto agora'),
  });
  expect(JSON.stringify(resposta)).not.toContain('segredo sintético');
  expect((await atual.listarPedidos('loja'))[0]?.pedido.etapa).toBe('lista_hortifruti');
});
it('mudança de revisão durante catálogo não divulga nomes nem sobrescreve intervenção', async () => {
  const atual = await preparar();
  const consultarCatalogo = fonte().mockImplementation(async () => {
    await atual.executar(async (t) => {
      const pedido = await t.obterPedidoAtivo!('loja', contato);
      await t.salvarPedido!('loja', contato, {
        ...pedido!,
        revisao: pedido!.revisao + 1,
        listaHortifruti: 'Abacaxi: 1 un',
      });
    });
    return { nomes: ['Banana'], validaAteEmMs: Date.now() + 3600000 };
  });
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarCatalogo,
  });
  await escolherHortifruti(receber);
  await receber.executar(entrada('tem banana?', 'concorrente'));
  const resposta = await atual.reservarMensagem('loja', 'concorrente');
  expect(resposta?.conteudo).toMatchObject({
    texto: expect.stringContaining('pedido foi atualizado'),
  });
  expect(JSON.stringify(resposta)).not.toContain('Banana');
  expect((await atual.listarPedidos('loja'))[0]?.pedido.listaHortifruti).toBe('Abacaxi: 1 un');
  expect(await atual.executar((t) => t.obterConversa('loja', contato))).toMatchObject({
    value: { estado: 'aguardando_humano' },
  });
});
it('endereço vigente é reutilizado no hortifruti e protege resumo por validade/sessão sem publicação de pratos', async () => {
  const atual = await preparar();
  const validade = Date.now() + 3600000;
  const consultarEndereco = vi.fn(() =>
    Promise.resolve({
      endereco: 'Rua Sintética, 10',
      validaAteEmMs: validade,
      sessaoCanalId: 'sessao:1',
    }),
  );
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
  });
  await escolherHortifruti(receber);
  for (const [i, mensagem] of ['Banana: 2 kg', 'entrega', 'Débito'].entries())
    expect((await receber.executar(entrada(mensagem, `p${String(i)}`))).ok).toBe(true);
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'confirmacao',
    estado: 'aguardando_revisao',
    endereco: 'Rua Sintética, 10',
    formaPagamento: 'debito',
  });
  const resposta = await atual.reservarMensagem('loja', 'p2');
  expect(resposta).toMatchObject({
    validaAteEmMs: validade,
    sessaoCanalId: 'sessao:1',
    conteudo: { texto: expect.stringContaining('Rua Sintética, 10') },
  });
});
it.each(['1', '2', '3', '4'])(
  'retirada finaliza com pagamento %s sem IA, endereço, observação ou confirmação extra',
  async (pagamento) => {
    const atual = await preparar();
    const assistente = vi.fn<AssistentePedido>(() => Promise.resolve(undefined));
    const consultarEndereco = vi.fn(() => Promise.resolve(undefined));
    const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
      assistente,
      consultarEndereco,
    });
    await escolherHortifruti(receber);
    assistente.mockClear();
    await receber.executar(entrada('Banana: 2 kg\nAbacaxi: 1 un', 'lista'));
    await receber.executar(entrada('2', 'retirada'));
    const fim = entrada(pagamento, 'pagamento');
    expect(await receber.executar(fim)).toMatchObject({
      ok: true,
      value: 'encaminhado_para_intencao',
    });
    const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    expect(pedido).toMatchObject({
      estado: 'aguardando_revisao',
      modalidade: 'retirada',
      endereco: '',
    });
    expect(assistente).not.toHaveBeenCalled();
    expect(consultarEndereco).not.toHaveBeenCalled();
    const resumo = await atual.reservarMensagem('loja', 'pagamento');
    expect(resumo?.conteudo).toMatchObject({
      texto: expect.stringContaining('Banana: 2 kg\nAbacaxi: 1 un'),
    });
    await atual.concluirMensagem(resumo!.idempotencia, { estado: 'enviada' });
    expect(await receber.executar(fim)).toMatchObject({ value: 'ignorado_duplicado' });
    expect((await atual.listarPedidos('loja'))[0]!.pedido).toEqual(pedido);
    expect(await atual.reservarMensagem('loja', 'pagamento')).toBeUndefined();
    expect(() =>
      criarDocumentoPedido(criarPerfilLoja(), pedido, { nome: null, telefone: null }, null),
    ).toThrow('Pedido não aprovado');
  },
);
it.each(['ausente', 'falha', 'vencido'])(
  'entrega com endereço %s pergunta uma vez e encaminha após endereço/pagamento',
  async (situacao) => {
    const atual = await preparar();
    const consultarEndereco = vi.fn(() =>
      situacao === 'falha'
        ? Promise.reject(new Error('erro sintético privado'))
        : Promise.resolve(
            situacao === 'ausente'
              ? undefined
              : {
                  endereco: 'Rua antiga, 1',
                  sessaoCanalId: 'sessao',
                  validaAteEmMs: Date.now() - 1,
                },
          ),
    );
    const registrarFalhaEndereco = vi.fn();
    const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
      consultarEndereco,
      registrarFalhaEndereco,
    });
    await escolherHortifruti(receber);
    for (const [i, mensagem] of ['Banana: 2 kg', '1'].entries())
      await receber.executar(entrada(mensagem, `inicio-entrega${String(i)}`));
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      estado: 'rascunho',
      etapa: 'endereco',
      endereco: '',
    });
    for (const [i, mensagem] of ['Rua Sintética, 10, Bairro Teste', '4'].entries())
      await receber.executar(entrada(mensagem, `fim-entrega${String(i)}`));
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      estado: 'aguardando_revisao',
      endereco: 'Rua Sintética, 10, Bairro Teste',
      formaPagamento: 'dinheiro',
    });
    expect(consultarEndereco).toHaveBeenCalledTimes(1);
    if (situacao === 'falha')
      expect(registrarFalhaEndereco).toHaveBeenCalledExactlyOnceWith(
        'ENDERECO_PEDIDO_INDISPONIVEL',
      );
  },
);
it('endereço verificado que vence antes do pagamento não finaliza nem divulga endereço antigo', async () => {
  const atual = await preparar();
  const consultarEndereco = vi.fn<ConsultaEnderecoPedido>(() =>
    Promise.resolve({
      endereco: 'Rua Sintética, 10',
      sessaoCanalId: 'sessao',
      validaAteEmMs: Date.now() + 3600000,
    }),
  );
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
  });
  await escolherHortifruti(receber);
  await receber.executar(entrada('Banana: 2 kg', 'lista'));
  await receber.executar(entrada('1', 'entrega'));
  consultarEndereco.mockResolvedValueOnce(undefined);
  await receber.executar(entrada('1', 'pagamento'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    estado: 'rascunho',
    etapa: 'endereco',
    endereco: '',
  });
  const resposta = await atual.reservarMensagem('loja', 'pagamento');
  expect(JSON.stringify(resposta)).not.toContain('Rua Sintética');
});
it('endereço alterado durante pagamento exige conferência antes de encaminhar', async () => {
  const atual = await preparar();
  const consultarEndereco = vi.fn(() =>
    Promise.resolve({
      endereco: 'Rua Sintética, 10',
      sessaoCanalId: 'sessao',
      validaAteEmMs: Date.now() + 3600000,
    }),
  );
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
  });
  await escolherHortifruti(receber);
  await receber.executar(entrada('Banana: 2 kg', 'lista'));
  await receber.executar(entrada('1', 'entrega'));
  consultarEndereco.mockResolvedValue({
    endereco: 'Rua Nova, 20',
    sessaoCanalId: 'sessao',
    validaAteEmMs: Date.now() + 3600000,
  });
  await receber.executar(entrada('1', 'pagamento'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    estado: 'rascunho',
    etapa: 'confirmacao',
    endereco: 'Rua Nova, 20',
  });
  await receber.executar(entrada('CONFIRMAR', 'conferencia'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
});
it('reinício preserva pagamento pendente; OI/continuar não finalizam nem consomem a escolha da forma', async () => {
  let atual = await preparar();
  let receber = criarRecebedorMensagemAtendimento(atual);
  await escolherHortifruti(receber);
  await receber.executar(entrada('Banana: 2 kg', 'lista'));
  await receber.executar(entrada('2', 'retirada'));
  atual.fechar();
  banco = undefined;
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  banco = atual;
  receber = criarRecebedorMensagemAtendimento(atual);
  await receber.executar(entrada('oi', 'volta'));
  await receber.executar(entrada('1', 'continuar'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    estado: 'rascunho',
    etapa: 'pagamento',
    formaPagamento: null,
    listaHortifruti: 'Banana: 2 kg',
  });
  await receber.executar(entrada('PIX', 'pagamento'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
});
it('reserva direta de IA recusa hortifruti sem consumir cota mesmo com configuração habilitada', async () => {
  const atual = await preparar();
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
  });
  const receber = criarRecebedorMensagemAtendimento(atual);
  await escolherHortifruti(receber);
  await receber.executar(entrada('Banana: 2 kg', 'lista'));
  const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
  const reservada = await atual.reservarConsultaIaPedido({
    lojaId: 'loja',
    contatoId: contato,
    pedidoId: pedido.id,
    revisao: pedido.revisao,
    correlacao: 'reserva-direta',
    recebidaEmMs: Date.now(),
    mensagem: 'Bananas maduras',
  });
  expect(reservada).toBe(false);
  const conexao = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    expect(conexao.prepare('SELECT COUNT(*) n FROM consultas_ia_pedido').get()).toEqual({ n: 0 });
  } finally {
    conexao.close();
  }
});
it.each(['outbox_atendimento', 'historico_pedidos_atendimento'] as const)(
  'falha em %s no pagamento reverte finalização, conversa, saída e histórico juntos',
  async (tabela) => {
    const atual = await preparar();
    const receber = criarRecebedorMensagemAtendimento(atual);
    await escolherHortifruti(receber);
    await receber.executar(entrada('Banana: 2 kg', 'lista'));
    await receber.executar(entrada('2', 'retirada'));
    const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    const conversa = await atual.executar((t) => t.obterConversa('loja', contato));
    const historico = await atual.historicoPedido('loja', pedido.id);
    const conexao = new DatabaseSync(join(pasta, 'teste.sqlite'));
    try {
      conexao.exec(
        `CREATE TRIGGER falha_hortifruti BEFORE INSERT ON ${tabela} BEGIN SELECT RAISE(ABORT,'Sintético'); END`,
      );
      const pagamento = entrada('PIX', 'pagamento');
      expect((await receber.executar(pagamento)).ok).toBe(false);
      expect((await atual.listarPedidos('loja'))[0]!.pedido).toEqual(pedido);
      expect(await atual.executar((t) => t.obterConversa('loja', contato))).toEqual(conversa);
      expect(await atual.historicoPedido('loja', pedido.id)).toEqual(historico);
      expect(await atual.reservarMensagem('loja', 'pagamento')).toBeUndefined();
      conexao.exec('DROP TRIGGER falha_hortifruti');
      expect((await receber.executar(pagamento)).ok).toBe(true);
      expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
    } finally {
      conexao.close();
    }
  },
);
it('restrição alimentar chama humano sem consultar catálogo; cardápio não mistura setores', async () => {
  const atual = await preparar();
  const consultarCatalogo = fonte();
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarCatalogo,
  });
  await escolherHortifruti(receber);
  await receber.executar(entrada('cardápio', 'cardapio'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.setor).toBe('hortifruti');
  expect((await atual.reservarMensagem('loja', 'cardapio'))?.conteudo).toMatchObject({
    texto: expect.stringContaining('trocar para o restaurante'),
  });
  await receber.executar(entrada('tem banana? tenho alergia', 'restricao'));
  expect(consultarCatalogo).not.toHaveBeenCalled();
  expect(await atual.executar((t) => t.obterConversa('loja', contato))).toMatchObject({
    value: { estado: 'aguardando_humano' },
  });
});
it.each([true, false])(
  'pedido livre antes do setor, com menu prévio %s, sobrevive ao reinício e não exige repetir lista',
  async (menuPrevio) => {
    let atual = await preparar();
    let receber = criarRecebedorMensagemAtendimento(atual);
    if (menuPrevio) await receber.executar(entrada('oi', 'oi'));
    const texto = 'Gostaria de:\n5peras\n1 repolho pequeno\ncebolinha';
    await receber.executar(entrada(texto, 'solicitacao'));
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      etapa: 'setor',
      setor: 'a_definir',
      solicitacaoInicial: texto,
    });
    atual.fechar();
    banco = undefined;
    atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
    banco = atual;
    receber = criarRecebedorMensagemAtendimento(atual);
    await receber.executar(entrada('2', 'setor'));
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      etapa: 'modalidade',
      setor: 'hortifruti',
      listaHortifruti: texto,
    });
    expect((await atual.listarPedidos('loja'))[0]?.pedido.solicitacaoInicial).toBeUndefined();
    await receber.executar(entrada('vou buscar', 'retirada'));
    await receber.executar(entrada('dinheiro', 'pagamento'));
    const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    expect(pedido).toMatchObject({
      estado: 'aguardando_revisao',
      listaHortifruti: texto,
      formaPagamento: 'dinheiro',
    });
    const aprovado = await atual.revisarPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'aprovar',
    });
    expect(
      criarDocumentoPedido(
        criarPerfilLoja(),
        aprovado.pedido,
        { nome: null, telefone: '5511999999999' },
        null,
      ),
    ).toContain(texto);
  },
);
it('pedido inicial por verbo sem quantidade também é conservado até escolher hortifruti', async () => {
  const atual = await preparar();
  const receber = criarRecebedorMensagemAtendimento(atual);
  const texto = 'quero peras e repolho pequeno';
  await receber.executar(entrada(texto, 'pedido'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.solicitacaoInicial).toBe(texto);
  await receber.executar(entrada('2', 'hortifruti'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'modalidade',
    listaHortifruti: texto,
  });
});
it.each([
  'quero PIX',
  'quero financeiro',
  'quero ajuda',
  'quero menu',
  'quero entrega',
  'quero pedido',
])('comando explícito %s não vira pedido original nem produto', async (mensagem) => {
  const atual = await preparar();
  const receber = criarRecebedorMensagemAtendimento(atual);
  await receber.executar(entrada('oi', 'oi'));
  await receber.executar(entrada(mensagem, 'comando'));
  const pedidos = await atual.listarPedidos('loja');
  if (['quero entrega', 'quero pedido'].includes(mensagem)) {
    expect(pedidos[0]?.pedido.solicitacaoInicial).toBeUndefined();
    await receber.executar(entrada('2', 'hortifruti'));
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      etapa: 'lista_hortifruti',
      setor: 'hortifruti',
    });
    expect((await atual.listarPedidos('loja'))[0]?.pedido.listaHortifruti).toBeUndefined();
  } else {
    expect(pedidos).toHaveLength(0);
    if (['quero PIX', 'quero financeiro'].includes(mensagem))
      expect(await atual.executar((t) => t.obterConversa('loja', contato))).toMatchObject({
        value: { estado: 'menu_outros' },
      });
  }
});
it('pedido livre após setor aceita produtos sem unidade e não pede correção de formato', async () => {
  const atual = await preparar();
  const receber = criarRecebedorMensagemAtendimento(atual);
  await escolherHortifruti(receber);
  const texto = '5 peras, repolho pequeno e cebolinha';
  await receber.executar(entrada(texto, 'lista-livre'));
  const resposta = await atual.reservarMensagem('loja', 'lista-livre');
  expect(resposta?.conteudo).toMatchObject({
    texto: expect.stringContaining('Como deseja receber'),
  });
  expect(JSON.stringify(resposta)).not.toContain('Informe quantidade/unidade');
  await receber.executar(entrada('2', 'retirada'));
  await receber.executar(entrada('PIX', 'pagamento'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    estado: 'aguardando_revisao',
    listaHortifruti: texto,
  });
});
it('retorno de rascunho antigo com lista sem unidade permite entrega com endereço Consumer vigente', async () => {
  const atual = await preparar();
  const consultarEndereco = vi.fn<ConsultaEnderecoPedido>(() =>
    Promise.resolve({
      endereco: 'Rua Sintética, 10',
      sessaoCanalId: 'sessao',
      validaAteEmMs: Date.now() + 3600000,
    }),
  );
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
  });
  await escolherHortifruti(receber);
  const p = (await atual.listarPedidos('loja'))[0]!.pedido;
  await atual.executar((t) =>
    t.salvarPedido!('loja', contato, {
      ...p,
      revisao: p.revisao + 1,
      listaHortifruti: 'peras e repolho pequeno',
    }),
  );
  await receber.executar(entrada('entrega', 'entrega'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'pagamento',
    endereco: 'Rua Sintética, 10',
    listaHortifruti: 'peras e repolho pequeno',
  });
  expect(consultarEndereco).toHaveBeenCalledTimes(1);
});
it('falha da outbox não deixa solicitação inicial/pedido parcial nem consome a entrada', async () => {
  const atual = await preparar();
  const conexao = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    conexao.exec(
      "CREATE TRIGGER falha_inicial BEFORE INSERT ON outbox_atendimento BEGIN SELECT RAISE(ABORT,'Sintético'); END",
    );
    const evento = entrada('5 peras\n1 repolho\ncebolinha', 'inicial');
    const receber = criarRecebedorMensagemAtendimento(atual);
    expect((await receber.executar(evento)).ok).toBe(false);
    expect(await atual.listarPedidos('loja')).toEqual([]);
    conexao.exec('DROP TRIGGER falha_inicial');
    expect((await receber.executar(evento)).ok).toBe(true);
    expect((await atual.listarPedidos('loja'))[0]?.pedido.solicitacaoInicial).toBe(
      '5 peras\n1 repolho\ncebolinha',
    );
  } finally {
    conexao.close();
  }
});
