import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { criarTradutorListaHortifruti } from '@application/atendimento/traduzir-lista-hortifruti';
import type { EventoMensagemRecebida } from '@contracts/index';
import {
  configuracaoIaPedidoInicial,
  type ProvedorInterpretacaoPedido,
} from '@contracts/ia-pedido';
import type { ConsultaCatalogoAtendimento } from '@contracts/catalogo-atendimento';
import { criarDocumentoPedido } from '@infrastructure/impressao/documento-pedido';
import { criarPerfilLoja } from '@contracts/perfil-loja';

const ORIGINAL = '6bananas; repolho pequeno; 6laranjas; salsa';
const ORGANIZADA = '6 BANANAS\nREPOLHO PEQUENO\n6 LARANJAS\nSALSA';
const CONTATO = '12345678@lid';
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
    contatoId: CONTATO,
    correlacao,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    observadaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto },
  };
}
async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-traducao-hortifruti-'));
  const atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    { lojaId: 'loja', configuracao: { menu: { nomeLoja: 'Loja sintética' } } },
  ]);
  banco = atual;
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
  });
  const consultar = vi.fn<ConsultaCatalogoAtendimento>(({ termo }) =>
    Promise.resolve({
      nomes:
        { banana: ['Banana'], repolho: ['Repolho'], laranja: ['Laranja'], salsa: ['Salsa'] }[
          termo
        ] ?? [],
      validaAteEmMs: Date.now() + 3_600_000,
    }),
  );
  const interpretar = vi.fn<ProvedorInterpretacaoPedido['interpretar']>(() =>
    Promise.resolve({
      exigeHumano: false,
      escolhas: [{ campo: 'lista_hortifruti', valor: ORGANIZADA, trecho: ORIGINAL }],
    }),
  );
  const tradutor = criarTradutorListaHortifruti(
    atual,
    { interpretar },
    { consultarCatalogo: consultar },
  );
  const receber = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, {
    tradutorHortifruti: tradutor,
  });
  for (const [i, texto] of ['oi', '2', '2'].entries())
    await receber.executar(entrada(texto, `inicio${String(i)}`));
  return { atual, consultar, interpretar, receber, tradutor };
}
it('organiza sem confirmar, preserva original/reinício e imprime somente a versão validada', async () => {
  const { atual, receber, interpretar } = await preparar();
  expect(await receber.executar(entrada(ORIGINAL, 'lista'))).toMatchObject({ ok: true });
  const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(pedido).toMatchObject({
    etapa: 'modalidade',
    estado: 'rascunho',
    listaHortifruti: ORIGINAL,
    listaHortifrutiOrganizada: ORGANIZADA,
  });
  expect((await atual.reservarMensagem('loja', 'lista'))?.conteudo).toMatchObject({
    texto: expect.stringContaining(ORGANIZADA),
  });
  expect(interpretar).toHaveBeenCalledOnce();
  const contexto = interpretar.mock.calls[0]![1];
  expect(contexto).toMatchObject({
    pratos: [],
    itemAtual: null,
    contextoLoja: '',
    etapa: 'lista_hortifruti',
    mensagem: ORIGINAL,
  });
  expect(JSON.stringify(contexto)).not.toContain(CONTATO);
  atual.fechar();
  banco = undefined;
  const novo = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  banco = novo;
  for (const [i, texto] of ['retirada', 'PIX'].entries())
    await criarRecebedorMensagemAtendimento(novo).executar(entrada(texto, `fim${String(i)}`));
  const recebido = (await novo.listarPedidos('loja'))[0]!.pedido;
  expect(recebido).toMatchObject({
    estado: 'aguardando_revisao',
    listaHortifruti: ORIGINAL,
    listaHortifrutiOrganizada: ORGANIZADA,
  });
  const aprovado = await novo.revisarPedido('loja', {
    id: recebido.id,
    revisao: recebido.revisao,
    acao: 'aprovar',
  });
  const documento = criarDocumentoPedido(
    criarPerfilLoja(),
    aprovado.pedido,
    { nome: null, telefone: '5511999999999' },
    null,
  );
  expect(documento).not.toContain(ORIGINAL);
  expect(documento).toContain(ORGANIZADA);
  expect(documento.split(ORGANIZADA)).toHaveLength(2);
});
it.each([
  '1 0 bananas\nrepolho pequeno\n6 laranjas\nsalsa',
  '6 bananas\nrepolho pequeno\n6 laranjas',
  '6 bananas\nrepolho pequeno\n6 laranjas\n1 salsa',
  '6 bananas\nrepolho grande\n6 laranjas\nsalsa',
  '6 laranjas\nrepolho pequeno\n6 bananas\nsalsa',
])('resposta inválida %s conserva original e permite concluir localmente', async (valor) => {
  const { atual, receber, interpretar } = await preparar();
  interpretar.mockResolvedValue({
    exigeHumano: false,
    escolhas: [{ campo: 'lista_hortifruti', valor, trecho: ORIGINAL }],
  });
  expect((await receber.executar(entrada(ORIGINAL, 'lista'))).ok).toBe(true);
  const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(pedido).toMatchObject({
    etapa: 'modalidade',
    estado: 'rascunho',
    listaHortifruti: ORIGINAL,
  });
  expect(pedido.listaHortifrutiOrganizada).not.toBe(valor);
  await receber.executar(entrada('2', 'retirada'));
  await receber.executar(entrada('PIX', 'pagamento'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
});
it.each(['erro', 'indisponivel', 'ambigua'])(
  'falha %s não pausa o fluxo do cliente',
  async (tipo) => {
    const { atual, receber, interpretar } = await preparar();
    if (tipo === 'erro') interpretar.mockRejectedValue(new Error('erro privado sintético'));
    else if (tipo === 'indisponivel') interpretar.mockResolvedValue(undefined);
    else interpretar.mockResolvedValue({ exigeHumano: true, escolhas: [] });
    expect((await receber.executar(entrada(ORIGINAL, 'lista'))).ok).toBe(true);
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      etapa: 'modalidade',
      estado: 'rascunho',
      listaHortifruti: ORIGINAL,
    });
    expect(await atual.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
      value: { estado: 'automatica' },
    });
    for (const [i, texto] of ['retirada', 'PIX'].entries())
      await receber.executar(entrada(texto, `fim-fallback-${String(i)}`));
    const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    const html = criarDocumentoPedido(
      criarPerfilLoja(),
      { ...pedido, estado: 'aprovado' },
      { nome: null, telefone: null },
      null,
    );
    expect(pedido.listaHortifrutiOrganizada).toBeUndefined();
    expect(html.split(ORIGINAL)).toHaveLength(2);
  },
);
it.each([
  '6 bananas rua sintética 1',
  '6 bananas 22 99869 0405',
  '6 bananas 22998690405',
  '6 bananas cliente Joana',
  'quero chocolate desconhecido',
  'MENU',
  'PIX',
  'oi',
  'tem banana?',
  'tenho alergia a banana',
])('conteúdo %s não é enviado ao modelo', async (texto) => {
  const { receber, interpretar } = await preparar();
  expect((await receber.executar(entrada(texto, 'entrada'))).ok).toBe(true);
  expect(interpretar).not.toHaveBeenCalled();
});
it.each(['audio', 'imagem'] as const)(
  'mídia %s não consulta IA nem preenche lista',
  async (categoria) => {
    const { receber, interpretar, atual } = await preparar();
    await receber.executar({
      ...entrada('', 'midia'),
      conteudo: { tipo: 'midia_nao_processada', categoria },
    });
    expect(interpretar).not.toHaveBeenCalled();
    expect((await atual.listarPedidos('loja'))[0]?.pedido.listaHortifruti).toBeUndefined();
  },
);
it.each(['catalogo', 'vencido', 'desabilitada', 'cota'])(
  '%s indisponível mantém caminho automático literal',
  async (motivo) => {
    const { receber, interpretar, atual, consultar } = await preparar();
    if (motivo === 'catalogo') consultar.mockRejectedValue(new Error('catálogo privado'));
    if (motivo === 'vencido') consultar.mockResolvedValue({ nomes: ['Banana'], validaAteEmMs: 1 });
    if (motivo === 'desabilitada')
      await atual.salvarConfiguracaoIaPedido('loja', configuracaoIaPedidoInicial());
    if (motivo === 'cota') {
      await atual.salvarConfiguracaoIaPedido('loja', {
        ...configuracaoIaPedidoInicial(),
        habilitada: true,
        modelo: 'gemini-sintetico',
        maxConsultasDia: 1,
      });
      await atual.reservarTesteIaPedido('loja', 'cota');
    }
    expect((await receber.executar(entrada(ORIGINAL, 'lista'))).ok).toBe(true);
    expect(interpretar).not.toHaveBeenCalled();
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
      etapa: 'modalidade',
      listaHortifruti: ORIGINAL,
    });
  },
);
it('configuração alterada durante geração não aplica organização antiga', async () => {
  const { atual, receber, interpretar } = await preparar();
  interpretar.mockImplementationOnce(async () => {
    await atual.salvarConfiguracaoIaPedido('loja', configuracaoIaPedidoInicial());
    return {
      exigeHumano: false,
      escolhas: [{ campo: 'lista_hortifruti', valor: ORGANIZADA, trecho: ORIGINAL }],
    };
  });
  await receber.executar(entrada(ORIGINAL, 'lista'));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.listaHortifrutiOrganizada).not.toBe(
    ORGANIZADA,
  );
});
it('pausa humana durante IA preserva rascunho e impede saída/resultado atrasados', async () => {
  const { atual, receber, interpretar } = await preparar();
  const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
  interpretar.mockImplementationOnce(async () => {
    await atual.registrarMensagemHumana({
      lojaId: 'loja',
      contatoId: CONTATO,
      correlacao: 'humano',
      observadaEmMs: Date.now(),
    });
    return {
      exigeHumano: false,
      escolhas: [{ campo: 'lista_hortifruti', valor: ORGANIZADA, trecho: ORIGINAL }],
    };
  });
  expect(await receber.executar(entrada(ORIGINAL, 'lista'))).toMatchObject({
    value: 'ignorado_automacao',
  });
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toEqual(anterior);
  expect(await atual.reservarMensagem('loja', 'lista')).toBeUndefined();
});
it('falha de outbox reverte original, organização, evento e revisão juntos', async () => {
  const { atual, receber } = await preparar();
  const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
  const teste = new DatabaseSync(join(pasta, 'teste.sqlite'));
  teste.exec(
    "CREATE TRIGGER falha_lista BEFORE INSERT ON outbox_atendimento BEGIN SELECT RAISE(ABORT,'falha sintética'); END;",
  );
  teste.close();
  expect((await receber.executar(entrada(ORIGINAL, 'lista'))).ok).toBe(false);
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toEqual(anterior);
});
it('lista sem separação comprovável continua literal e finaliza sem IA inventar associações', async () => {
  const { atual, receber, interpretar } = await preparar();
  const original = '6bananas repolho pequeno 6laranjas salsa';
  interpretar.mockResolvedValue({
    exigeHumano: false,
    escolhas: [
      {
        campo: 'lista_hortifruti',
        valor: ORGANIZADA,
        trecho: original,
      },
    ],
  });
  await receber.executar(entrada(original, 'lista'));
  const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(pedido.listaHortifruti).toBe(original);
  expect(pedido.listaHortifrutiOrganizada).not.toBe(ORGANIZADA);
  for (const [i, texto] of ['retirada', 'PIX'].entries())
    await receber.executar(entrada(texto, `fim${String(i)}`));
  expect((await atual.listarPedidos('loja'))[0]?.pedido.estado).toBe('aguardando_revisao');
});
it('falha Result da leitura é diagnosticada sem expor texto e não chama provedor', async () => {
  const { atual, interpretar, consultar } = await preparar();
  const registrar = vi.fn();
  const tradutor = criarTradutorListaHortifruti(
    atual,
    { interpretar },
    { consultarCatalogo: consultar, registrar },
  );
  vi.spyOn(atual, 'executar').mockResolvedValueOnce({
    ok: false,
    error: {
      codigo: 'TRANSACAO_ATENDIMENTO_FALHOU',
      mensagem: 'Informação privada sintética',
      recuperavel: true,
    },
  });
  expect(await tradutor(entrada(ORIGINAL, 'erro'))).toBeUndefined();
  expect(registrar).toHaveBeenCalledWith('IA_HORTIFRUTI_FALLBACK');
  expect(JSON.stringify(registrar.mock.calls)).not.toContain('Informação privada');
  expect(interpretar).not.toHaveBeenCalled();
});
it('lista já compreendida localmente avança sem latência nem cota de IA', async () => {
  const { atual, receber, interpretar, consultar } = await preparar();
  await receber.executar(entrada('Banana: 2 kg\nRepolho: 1 un', 'lista'));
  expect(interpretar).not.toHaveBeenCalled();
  expect(consultar).not.toHaveBeenCalled();
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'modalidade',
    listaHortifruti: 'Banana: 2 kg\nRepolho: 1 un',
  });
});
