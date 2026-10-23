import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import type { EventoMensagemRecebida } from '@contracts/index';
import type { ConsultaEnderecoPedido } from '@contracts/endereco-pedido';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';
const prato = {
  id: 'b',
  nome: 'Bisteca',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Aipim'],
  opcoesSalada: ['Verde'],
};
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
  pasta = await mkdtemp(join(tmpdir(), 'vhub-endereco-pedido-'));
  const data = dataOperacionalAtendimento(Date.now());
  const atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Sintética' },
        publicacaoCardapio: { data, opcoesPedidos: '', somenteQuentinhas: false, pratos: [prato] },
      },
    },
  ]);
  banco = atual;
  const pedido = {
    ...criarPedidoAssistido('pedido', data, Date.now()),
    etapa: 'modalidade' as const,
    itens: [
      {
        prato,
        quantidade: 1,
        formato: 'QT',
        guarnicao: 'Aipim',
        salada: 'Verde',
        observacoes: 'Feijão separado',
      },
    ],
  };
  expect(
    (
      await atual.executar(async (t) => {
        await t.salvarPedido!('loja', contato, pedido);
        await t.salvarConversa('loja', contato, {
          estado: 'automatica',
          ultimaInteracaoEmMs: Date.now(),
        });
      })
    ).ok,
  ).toBe(true);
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
  return vi.fn<ConsultaEnderecoPedido>(() =>
    Promise.resolve({
      endereco: 'Rua Sintética, 10',
      validaAteEmMs: Date.now() + 3600000,
      sessaoCanalId: 'sessao:1',
    }),
  );
}
it.each(['1', 'opção 1', 'quero entrega'])(
  'reutiliza endereço e mantém sessão/TTL quando modalidade é %s',
  async (modalidade) => {
    const atual = await preparar();
    const consultarEndereco = fonte();
    const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
      consultarEndereco,
    });
    for (const [i, mensagem] of [modalidade, '1'].entries())
      expect((await receber.executar(entrada(mensagem, `a${String(i)}`))).ok).toBe(true);
    expect(consultarEndereco).toHaveBeenCalled();
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      etapa: 'confirmacao',
      estado: 'aguardando_revisao',
      recebidoNaPrevia: true,
      endereco: 'Rua Sintética, 10',
      formaPagamento: 'pix',
    });
    expect(await atual.reservarMensagem('loja', 'a1')).toMatchObject({
      sessaoCanalId: 'sessao:1',
      validaAteEmMs: expect.any(Number),
      conteudo: { texto: expect.stringContaining('Endereço: Rua Sintética, 10') },
    });
  },
);
it('endereço salvo e pagamento atravessam reinício; resumo fica restrito à sessão e revisão', async () => {
  let atual = await preparar();
  const consultarEndereco = fonte();
  const receber = () =>
    criarRecebedorMensagemAtendimento(atual, undefined, Date.now, { consultarEndereco });
  expect((await receber().executar(entrada('entrega', 'm1'))).ok).toBe(true);
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'pagamento',
    endereco: 'Rua Sintética, 10',
    formaPagamento: null,
  });
  atual.fechar();
  banco = undefined;
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  banco = atual;
  for (const [i, mensagem] of ['Débito', 'RESUMO'].entries())
    expect((await receber().executar(entrada(mensagem, `r${String(i)}`))).ok).toBe(true);
  const pedido = (await atual.listarPedidos('loja'))[0]?.pedido;
  expect(pedido).toMatchObject({
    etapa: 'confirmacao',
    formaPagamento: 'debito',
    endereco: 'Rua Sintética, 10',
  });
  const resumo = await atual.reservarMensagem('loja', 'r1');
  expect(resumo).toMatchObject({
    sessaoCanalId: 'sessao:1',
    validaAteEmMs: expect.any(Number),
    conteudo: { texto: expect.stringContaining('Rua Sintética, 10') },
  });
  expect(resumo?.conteudo).toMatchObject({
    texto: expect.stringContaining('Débito · pagamento a conferir'),
  });
  await receber().executar(entrada('CONFIRMAR', 'confirmacao'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
  expect(await receber().executar(entrada('CONFIRMAR', 'confirmacao'))).toMatchObject({
    ok: true,
    value: 'ignorado_duplicado',
  });
});
it('resumo ampliado pelo endereço atualizado preserva pedido e faz handoff sem rollback', async () => {
  const atual = await preparar();
  const data = dataOperacionalAtendimento(Date.now());
  const pratoGrande = {
    ...prato,
    nome: 'Bisteca ' + 'b'.repeat(72),
    acompanhamentos: Array.from({ length: 10 }, (_v, n) => String(n) + 'a'.repeat(75)),
  };
  await atual.salvarConfiguracao('loja', {
    menu: { nomeLoja: 'Sintética' },
    publicacaoCardapio: {
      data,
      opcoesPedidos: '',
      somenteQuentinhas: false,
      pratos: [pratoGrande],
    },
  });
  const base = {
    ...criarPedidoAssistido('pedido', data, Date.now()),
    revisao: 1,
    etapa: 'confirmacao' as const,
    modalidade: 'entrega' as const,
    endereco: 'Rua, 10',
    formaPagamento: 'pix' as const,
    enderecoCadastrado: { validaAteEmMs: Date.now() + 3600000, sessaoCanalId: 'sessao:1' },
    itens: Array.from({ length: 3 }, () => ({
      prato: pratoGrande,
      quantidade: 1,
      formato: 'QT',
      guarnicao: 'Aipim',
      salada: 'Verde',
      observacoes: 'o'.repeat(240),
    })),
  };
  const pedido = {
    ...base,
    observacoes: 'o'.repeat(
      Math.max(0, Math.min(400, 4050 - perguntarEtapaPedido(base).length - 30)),
    ),
  };
  expect(perguntarEtapaPedido(pedido).length).toBeLessThanOrEqual(4096);
  const endereco = 'Rua Atualizada, ' + 'c'.repeat(210);
  expect(perguntarEtapaPedido({ ...pedido, endereco }).length).toBeGreaterThan(4096);
  expect((await atual.executar((t) => t.salvarPedido!('loja', contato, pedido))).ok).toBe(true);
  const consultarEndereco = fonte().mockResolvedValue({
    endereco,
    validaAteEmMs: Date.now() + 3600000,
    sessaoCanalId: 'sessao:1',
  });
  expect(
    (
      await criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
        consultarEndereco,
      }).executar(entrada('confirmar', 'longo'))
    ).ok,
  ).toBe(true);
  const salvo = (await atual.listarPedidos('loja'))[0]?.pedido;
  expect(salvo).toMatchObject({ estado: 'rascunho', endereco, observacoes: pedido.observacoes });
  expect(salvo?.itens).toEqual(pedido.itens);
  expect(await atual.executar((t) => t.obterConversa('loja', contato))).toMatchObject({
    value: { estado: 'aguardando_humano' },
  });
  const resposta = await atual.reservarMensagem('loja', 'longo');
  expect(resposta?.conteudo).toMatchObject({ texto: expect.stringContaining('preservadas') });
  expect(resposta?.conteudo).not.toMatchObject({ texto: expect.stringContaining(endereco) });
});
it('ausência ou erro da fonte pergunta endereço e não usa nome ou histórico como autenticação', async () => {
  const atual = await preparar();
  const consultarEndereco = fonte().mockRejectedValueOnce(new Error('Erro privado'));
  const registrarFalhaEndereco = vi.fn();
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
    registrarFalhaEndereco,
  });
  expect((await receber.executar(entrada('delivery', 'm1'))).ok).toBe(true);
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'endereco',
    endereco: '',
  });
  await receber.executar(entrada('Rua Informada, 20', 'm2'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'pagamento',
    endereco: 'Rua Informada, 20',
  });
  expect(consultarEndereco).toHaveBeenCalledTimes(1);
  expect(registrarFalhaEndereco).toHaveBeenCalledExactlyOnceWith('ENDERECO_PEDIDO_INDISPONIVEL');
});
it('resultado preparado em revisão antiga não sobrescreve intervenção concorrente', async () => {
  const atual = await preparar();
  const consultarEndereco = fonte().mockImplementationOnce(async () => {
    await atual.executar(async (t) => {
      const pedido = await t.obterPedidoAtivo!('loja', contato);
      if (pedido)
        await t.salvarPedido!('loja', contato, {
          ...pedido,
          revisao: pedido.revisao + 1,
          observacoes: 'Alteração concorrente',
        });
    });
    return {
      endereco: 'Rua Privada',
      validaAteEmMs: Date.now() + 3600000,
      sessaoCanalId: 'sessao:1',
    };
  });
  expect(
    (
      await criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
        consultarEndereco,
      }).executar(entrada('entrega', 'm1'))
    ).ok,
  ).toBe(true);
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'endereco',
    endereco: '',
    observacoes: 'Alteração concorrente',
  });
});
it('fonte indisponível após recebimento não republica endereço e preserva a notinha recebida', async () => {
  const atual = await preparar();
  const consultarEndereco = fonte();
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
  });
  for (const [i, mensagem] of ['entrega', 'PIX', 'sem observações'].entries())
    await receber.executar(entrada(mensagem, `m${String(i)}`));
  consultarEndereco.mockResolvedValueOnce(undefined);
  await receber.executar(entrada('RESUMO', 'confirmacao'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    estado: 'aguardando_revisao',
    etapa: 'confirmacao',
    endereco: 'Rua Sintética, 10',
    formaPagamento: 'pix',
  });
  expect((await atual.reservarMensagem('loja', 'confirmacao'))?.conteudo).toMatchObject({
    texto: expect.not.stringContaining('Rua Sintética'),
  });
});
it('endereço atualizado na fonte não substitui a notinha recebida nem republica endereço divergente', async () => {
  const atual = await preparar();
  const consultarEndereco = fonte();
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    consultarEndereco,
  });
  for (const [i, mensagem] of ['entrega', 'Crédito', 'sem observações'].entries())
    await receber.executar(entrada(mensagem, `m${String(i)}`));
  consultarEndereco.mockResolvedValueOnce({
    endereco: 'Rua Atualizada, 20',
    validaAteEmMs: Date.now() + 3600000,
    sessaoCanalId: 'sessao:1',
  });
  await receber.executar(entrada('RESUMO', 'confirmacao'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    estado: 'aguardando_revisao',
    etapa: 'confirmacao',
    endereco: 'Rua Sintética, 10',
    formaPagamento: 'credito',
  });
  expect((await atual.reservarMensagem('loja', 'confirmacao'))?.conteudo).toMatchObject({
    texto: expect.not.stringContaining('Rua '),
  });
});
it.each(['ATENDENTE', 'CANCELAR'])(
  'aviso %s não usa sessão/validade antiga se não contém endereço',
  async (comando) => {
    const atual = await preparar();
    const consultarEndereco = fonte();
    const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
      consultarEndereco,
    });
    await receber.executar(entrada('entrega', 'm1'));
    consultarEndereco.mockResolvedValue({
      endereco: 'Rua Privada',
      validaAteEmMs: Date.now() - 1,
      sessaoCanalId: 'sessao:antiga',
    });
    await receber.executar(entrada(comando, 'aviso'));
    const aviso = await atual.reservarMensagem('loja', 'aviso');
    expect(aviso).toBeDefined();
    expect(aviso?.sessaoCanalId).toBeUndefined();
    if (aviso?.validaAteEmMs !== undefined) expect(aviso.validaAteEmMs).toBeGreaterThan(Date.now());
    expect(aviso?.conteudo).not.toMatchObject({ texto: expect.stringContaining('Rua Sintética') });
    expect((await atual.listarPedidos('loja'))[0]?.pedido.itens[0]?.observacoes).toBe(
      'Feijão separado',
    );
  },
);
