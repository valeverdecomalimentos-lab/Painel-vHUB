import { describe, expect, it } from 'vitest';
import {
  DURACAO_CONVERSA_PADRAO_MS,
  avaliarDisponibilidadeProduto,
  avaliarGateEntradaAtendimento,
  criarMenuAtendimento,
  decidirEntradaAtendimento,
  resolverOpcaoMenu,
  type EntradaPermitidaAtendimento,
  type EventoEntradaAtendimento,
  type EvidenciaEstoqueProduto,
} from './menu-atendimento';

function liberarEntrada(
  entrada: Partial<EventoEntradaAtendimento> = {},
): EntradaPermitidaAtendimento {
  const resultado = avaliarGateEntradaAtendimento({
    evento: {
      correlacao: 'evento-1',
      direcao: 'recebida',
      mensagem: 'Boa tarde',
      agoraEmMs: 2_000,
      ...entrada,
    },
    correlacaoJaProcessada: false,
    atendimentoAutomaticoBloqueado: false,
  });
  if (resultado.acao !== 'processar') throw new Error('Entrada de teste não foi liberada.');
  return resultado.entrada;
}

function evidenciaValida(
  quantidade: number,
  alteracoes: Partial<EvidenciaEstoqueProduto> = {},
): EvidenciaEstoqueProduto {
  return {
    quantidade,
    produtoAtivo: true,
    estoqueControlado: true,
    coletadoEmMs: 1_000,
    validoAteEmMs: 3_000,
    ...alteracoes,
  };
}

describe('menu de atendimento', () => {
  it('monta saudação e as quatro opções obrigatórias', () => {
    const resultado = criarMenuAtendimento({ nomeLoja: 'Vale Verde' });

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.value.opcoes).toHaveLength(4);
    expect(resultado.value.texto).toContain('1 - Cardápio do dia');
    expect(resultado.value.texto).toContain('4 - Outros: finanças, PIX e mais opções');
  });

  it('aceita rótulos configurados pela loja sem alterar o padrão global', () => {
    const personalizado = criarMenuAtendimento({
      nomeLoja: 'Loja',
      rotulos: { cardapio: 'Almoço de hoje' },
    });
    const padrao = criarMenuAtendimento({ nomeLoja: 'Outra loja' });

    expect(personalizado.ok && personalizado.value.texto).toContain('1 - Almoço de hoje');
    expect(padrao.ok && padrao.value.texto).toContain('1 - Cardápio do dia');
  });

  it('devolve opções congeladas contra mutação acidental em runtime', () => {
    const resultado = criarMenuAtendimento({ nomeLoja: 'Loja' });

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(Object.isFrozen(resultado.value)).toBe(true);
    expect(Object.isFrozen(resultado.value.opcoes)).toBe(true);
    expect(resultado.value.opcoes.every(Object.isFrozen)).toBe(true);
  });

  it('recusa loja sem nome', () => {
    const resultado = criarMenuAtendimento({ nomeLoja: '  ' });

    expect(resultado).toEqual({
      ok: false,
      error: {
        codigo: 'NOME_LOJA_OBRIGATORIO',
        mensagem: 'Informe o nome da loja para montar o atendimento.',
      },
    });
  });

  it('recusa nome que alteraria a estrutura do menu', () => {
    expect(criarMenuAtendimento({ nomeLoja: 'Loja\n5 - Link externo' }).ok).toBe(false);
  });

  it('recusa saudação maior que o limite', () => {
    expect(criarMenuAtendimento({ nomeLoja: 'Loja', saudacao: 'a'.repeat(241) }).ok).toBe(false);
  });

  it('recusa rótulo vazio, longo ou com quebra de linha', () => {
    expect(criarMenuAtendimento({ nomeLoja: 'Loja', rotulos: { cardapio: ' ' } }).ok).toBe(false);
    expect(
      criarMenuAtendimento({ nomeLoja: 'Loja', rotulos: { cardapio: 'a'.repeat(81) } }).ok,
    ).toBe(false);
    expect(
      criarMenuAtendimento({ nomeLoja: 'Loja', rotulos: { cardapio: 'Hoje\nAmanhã' } }).ok,
    ).toBe(false);
  });
});

describe('gate de entrada', () => {
  const evento = {
    correlacao: 'evento-1',
    direcao: 'recebida' as const,
    mensagem: 'Olá',
    agoraEmMs: 1_000,
  };

  it.each(['PARAR', 'sair.', 'Cancelar!', 'NÃO   QUERO', 'Pare'])(
    '%s registra opt-out',
    (mensagem) => {
      expect(
        avaliarGateEntradaAtendimento({
          evento: { ...evento, mensagem },
          correlacaoJaProcessada: false,
          atendimentoAutomaticoBloqueado: false,
        }),
      ).toEqual({ acao: 'registrar_opt_out', escopo: 'todas_proativas' });
    },
  );

  it('preserva o escopo de um opt-out seletivo', () => {
    expect(
      avaliarGateEntradaAtendimento({
        evento: { ...evento, mensagem: 'parar promoções' },
        correlacaoJaProcessada: false,
        atendimentoAutomaticoBloqueado: false,
      }),
    ).toEqual({ acao: 'registrar_opt_out', escopo: 'divulgacao_promocional' });
  });

  it('descarta correlação repetida antes do atendimento', () => {
    expect(
      avaliarGateEntradaAtendimento({
        evento,
        correlacaoJaProcessada: true,
        atendimentoAutomaticoBloqueado: false,
      }),
    ).toEqual({ acao: 'ignorar_duplicado' });
  });

  it('descarta mensagem própria para impedir loop', () => {
    expect(
      avaliarGateEntradaAtendimento({
        evento: { ...evento, direcao: 'propria' },
        correlacaoJaProcessada: false,
        atendimentoAutomaticoBloqueado: false,
      }),
    ).toEqual({ acao: 'ignorar_mensagem_propria' });
  });

  it('não libera contato já suprimido', () => {
    expect(
      avaliarGateEntradaAtendimento({
        evento,
        correlacaoJaProcessada: false,
        atendimentoAutomaticoBloqueado: true,
      }),
    ).toEqual({ acao: 'ignorar_suprimido' });
  });

  it('libera somente evento válido após opt-out e idempotência', () => {
    const resultado = avaliarGateEntradaAtendimento({
      evento,
      correlacaoJaProcessada: false,
      atendimentoAutomaticoBloqueado: false,
    });

    expect(resultado.acao).toBe('processar');
    if (resultado.acao !== 'processar') return;
    expect(resultado.entrada.correlacao).toBe('evento-1');
  });
});

describe('decisão de conversa', () => {
  it('apresenta o menu na primeira interação', () => {
    expect(decidirEntradaAtendimento(liberarEntrada())).toBe('apresentar_menu');
  });

  it('não repete o menu durante uma conversa ativa', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({
          mensagem: 'Vocês vendem banana?',
          conversa: { estado: 'automatica', ultimaInteracaoEmMs: 1_000 },
        }),
      ),
    ).toBe('continuar_conversa');
  });

  it('reapresenta o menu por comando com acento ou pontuação', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({
          mensagem: 'Início!',
          conversa: { estado: 'automatica', ultimaInteracaoEmMs: 1_000 },
        }),
      ),
    ).toBe('apresentar_menu');
  });

  it('aceita comando de menu configurado pela loja', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({
          mensagem: 'Opções',
          comandosMenu: ['opcoes'],
          conversa: { estado: 'automatica', ultimaInteracaoEmMs: 1_000 },
        }),
      ),
    ).toBe('apresentar_menu');
  });

  it.each(['aguardando_humano', 'humana', 'suprimida'] as const)(
    'mantém a automação suspensa no estado %s',
    (estado) => {
      expect(
        decidirEntradaAtendimento(
          liberarEntrada({ conversa: { estado, ultimaInteracaoEmMs: 1_000 } }),
        ),
      ).toBe('ignorar_automacao');
    },
  );

  it('não dispara outra automação enquanto uma ferramenta está pendente', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({
          conversa: { estado: 'aguardando_ferramenta', ultimaInteracaoEmMs: 1_000 },
        }),
      ),
    ).toBe('aguardar_processamento');
  });

  it.each(['nova', 'expirada', 'encerrada'] as const)('apresenta menu no estado %s', (estado) => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({ conversa: { estado, ultimaInteracaoEmMs: 1_000 } }),
      ),
    ).toBe('apresentar_menu');
  });

  it('inicia outra conversa depois da expiração padrão', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({
          agoraEmMs: DURACAO_CONVERSA_PADRAO_MS,
          conversa: { estado: 'automatica', ultimaInteracaoEmMs: 0 },
        }),
      ),
    ).toBe('apresentar_menu');
  });

  it('usa a duração padrão quando a configuração é inválida', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({
          duracaoConversaMs: Number.POSITIVE_INFINITY,
          conversa: { estado: 'automatica', ultimaInteracaoEmMs: 1_000 },
        }),
      ),
    ).toBe('continuar_conversa');
  });

  it('não mantém conversa ativa com relógio futuro', () => {
    expect(
      decidirEntradaAtendimento(
        liberarEntrada({ conversa: { estado: 'automatica', ultimaInteracaoEmMs: 3_000 } }),
      ),
    ).toBe('apresentar_menu');
  });

  it.each([
    ['1.', 'cardapio'],
    ['B dia,1', 'cardapio'],
    ['Bom dia 2', 'delivery'],
    ['Olá! 3', 'duvidas_atendente'],
    ['delivery?', 'delivery'],
    ['Atendente!', 'duvidas_atendente'],
    ['PIX', 'outros'],
    ['quero o cardápio', 'cardapio'],
    ['me mostre o cardápio por favor', 'cardapio'],
    ['quero fazer um pedido', 'delivery'],
    ['quero falar com atendente', 'duvidas_atendente'],
  ] as const)('resolve %s como %s', (mensagem, esperado) => {
    expect(resolverOpcaoMenu(mensagem)).toBe(esperado);
  });

  it('aceita sinônimo de opção configurado pela loja', () => {
    expect(resolverOpcaoMenu('almoço', { cardapio: ['almoco'] })).toBe('cardapio');
  });
  it('destaca comandos e explica navegação pelo teclado sem alterar dados configurados', () => {
    const r = criarMenuAtendimento({ nomeLoja: 'Loja' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.texto).toContain('*1 - Cardápio do dia*\n*2 - Delivery e produtos*');
    expect(r.value.texto).toContain('teclado numérico');
    expect(r.value.texto).toContain('*MENU*');
    expect(r.value.texto).toContain('*ATENDENTE*');
    expect(r.value.opcoes[0]?.rotulo).toBe('Cardápio do dia');
  });

  it('não escolhe opção quando sinônimos configurados colidem', () => {
    expect(
      resolverOpcaoMenu('comprar', { cardapio: ['comprar'], delivery: ['comprar'] }),
    ).toBeUndefined();
  });

  it('não converte comando de opt-out em opção personalizada', () => {
    expect(resolverOpcaoMenu('PARAR', { delivery: ['parar'] })).toBeUndefined();
  });

  it('não resolve uma intenção desconhecida por inferência', () => {
    expect(resolverOpcaoMenu('quero uma coisa diferente')).toBeUndefined();
    expect(resolverOpcaoMenu('1e2')).toBeUndefined();
    expect(resolverOpcaoMenu('Bom dia, 1 e 2')).toBeUndefined();
  });
});

describe('disponibilidade de produto', () => {
  it('marca estoque positivo e vigente como disponível', () => {
    expect(
      avaliarDisponibilidadeProduto({
        evidencia: evidenciaValida(0.5),
        oferecerSemEstoque: false,
        agoraEmMs: 2_000,
      }),
    ).toBe('disponivel');
  });

  it('oculta estoque zero por padrão', () => {
    expect(
      avaliarDisponibilidadeProduto({
        evidencia: evidenciaValida(0),
        oferecerSemEstoque: false,
        agoraEmMs: 2_000,
      }),
    ).toBe('ocultar_sem_estoque');
  });

  it('permite sugerir estoque zero sem afirmar disponibilidade', () => {
    expect(
      avaliarDisponibilidadeProduto({
        evidencia: evidenciaValida(0),
        oferecerSemEstoque: true,
        agoraEmMs: 2_000,
      }),
    ).toBe('sugerir_com_indisponibilidade');
  });

  it('oculta produto inativo mesmo com quantidade positiva', () => {
    expect(
      avaliarDisponibilidadeProduto({
        evidencia: evidenciaValida(10, { produtoAtivo: false }),
        oferecerSemEstoque: true,
        agoraEmMs: 2_000,
      }),
    ).toBe('ocultar_indisponivel');
  });

  it.each([
    evidenciaValida(-1),
    evidenciaValida(1, { estoqueControlado: false }),
    evidenciaValida(1, { validoAteEmMs: 1_999 }),
    evidenciaValida(1, { coletadoEmMs: 2_001 }),
  ])('trata evidência inválida ou vencida como desconhecida', (evidencia) => {
    expect(
      avaliarDisponibilidadeProduto({ evidencia, oferecerSemEstoque: true, agoraEmMs: 2_000 }),
    ).toBe('desconhecida');
  });
});
