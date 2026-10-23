import { describe, expect, it } from 'vitest';
import {
  criarPedidoAssistido,
  possuiSolicitacaoLivrePedido,
  validarPedidoAssistido,
  type PedidoAssistido,
} from './pedido-assistido';
import { avancarPedidoAssistido } from './avancar-pedido';
import { listaHortifrutiCompleta, listaHortifrutiRecebida } from './lista-hortifruti';
import { perguntarEtapaPedido, resumirPedidoAssistido } from './resumo-pedido';
describe('setor e lista do hortifruti', () => {
  it('seleciona hortifruti sem pratos e encaminha após pagamento, sem confirmação extra ou inferência de estoque', () => {
    let pedido = {
      ...criarPedidoAssistido('p', '2026-10-12', 1),
      setor: 'a_definir' as const,
      etapa: 'setor' as const,
    } as ReturnType<typeof criarPedidoAssistido>;
    for (const mensagem of ['2', 'Banana: 2 kg\nAbacaxi: 1 un', 'retirada', 'PIX'])
      pedido = avancarPedidoAssistido(pedido, [], mensagem, 2).pedido;
    expect(pedido).toMatchObject({
      setor: 'hortifruti',
      estado: 'aguardando_revisao',
      itens: [],
      formaPagamento: 'pix',
    });
    expect(validarPedidoAssistido(pedido)).toEqual(pedido);
    expect(resumirPedidoAssistido(pedido)).toContain('Banana: 2 kg');
    expect(resumirPedidoAssistido(pedido)).not.toContain('Guarnição');
  });
  it('acumula produtos, evita repetir a mesma linha e permite corrigir a lista explicitamente', () => {
    let pedido = {
      ...criarPedidoAssistido('p', '2026-10-12', 1),
      setor: 'hortifruti' as const,
      etapa: 'lista_hortifruti' as const,
    } as ReturnType<typeof criarPedidoAssistido>;
    for (const mensagem of ['Banana: 2 kg', 'Abacaxi: 1 un', 'Abacaxi: 1 un'])
      pedido = avancarPedidoAssistido(pedido, [], mensagem, 2).pedido;
    expect(pedido.listaHortifruti).toBe('Banana: 2 kg\nAbacaxi: 1 un');
    pedido = avancarPedidoAssistido(pedido, [], 'Banana: 2 kg\nAbacaxi: 1 un', 3).pedido;
    expect(pedido.listaHortifruti).toBe('Banana: 2 kg\nAbacaxi: 1 un');
    pedido = avancarPedidoAssistido(pedido, [], 'MAIS', 3).pedido;
    expect(pedido.etapa).toBe('lista_hortifruti');
    pedido = avancarPedidoAssistido(pedido, [], 'LISTA: Banana: 1 kg\nAbacaxi: 2 un', 4).pedido;
    expect(pedido.listaHortifruti).toBe('Banana: 1 kg\nAbacaxi: 2 un');
    expect(pedido.etapa).toBe('modalidade');
    pedido = avancarPedidoAssistido(pedido, [], 'LISTA: Banana: 3 kg', 5).pedido;
    expect(pedido.listaHortifruti).toBe('Banana: 3 kg');
    expect(pedido.etapa).toBe('modalidade');
  });
  it('pergunta de preço não entra na lista nem apaga produtos', () => {
    const pedido = {
      ...criarPedidoAssistido('p', '2026-10-12', 1),
      setor: 'hortifruti' as const,
      etapa: 'lista_hortifruti' as const,
      listaHortifruti: 'Banana: 2 kg',
    };
    expect(avancarPedidoAssistido(pedido, [], 'Qual o preço do abacaxi?', 2)).toMatchObject({
      exigeHumano: true,
      pedido: { listaHortifruti: 'Banana: 2 kg' },
    });
  });
  it('restrição antes da escolha de setor é preservada e chama atendente', () => {
    const pedido = {
      ...criarPedidoAssistido('p', '2026-10-12', 1),
      setor: 'a_definir' as const,
      etapa: 'setor' as const,
    };
    const resultado = avancarPedidoAssistido(pedido, [], 'Tenho alergia a amendoim', 2);
    expect(resultado).toMatchObject({
      exigeHumano: true,
      pedido: { observacoes: 'Tenho alergia a amendoim', setor: 'a_definir' },
    });
  });
  it('nota médica excedente não sobrescreve notas anteriores nem afirma ter salvado conteúdo maior que o limite', () => {
    const pedido = {
      ...criarPedidoAssistido('p', '2026-10-12', 1),
      setor: 'a_definir' as const,
      etapa: 'setor' as const,
      observacoes: 'x'.repeat(400),
    };
    const resultado = avancarPedidoAssistido(pedido, [], 'Tenho alergia a amendoim', 2);
    expect(resultado.exigeHumano).toBe(true);
    expect(resultado.pedido.observacoes).toBe(pedido.observacoes);
    expect(resultado.texto).not.toContain('ficou registrada');
    expect(resultado.texto).toContain('mensagem completa');
  });
  it.each([
    'Banana',
    'Banana: 2',
    'Banana: 0 kg',
    'Banana: -1 kg',
    'Banana: 2 kg R$ 10',
    '2 kg Banana\nAbacaxi',
  ])('distingue texto não estruturado sem inventar quantidade/unidade: %s', (lista) => {
    expect(listaHortifrutiCompleta(lista)).toBe(false);
    expect(listaHortifrutiRecebida(lista)).toBe(true);
  });
  it.each(['2 kg de Banana', 'Banana: 0,5 kg', '2 un Abacaxi; Maçã: 500 g'])(
    'aceita intenção de quantidade sem orçamento: %s',
    (lista) => {
      expect(listaHortifrutiCompleta(lista)).toBe(true);
    },
  );
  it('pedido antigo sem setor continua restaurante, e setor indefinido não aprova', () => {
    const pedido = criarPedidoAssistido('p', '2026-10-12', 1);
    expect(validarPedidoAssistido(pedido).setor).toBeUndefined();
    expect(() =>
      validarPedidoAssistido({ ...pedido, setor: 'a_definir', estado: 'aprovado' }),
    ).toThrow();
  });
});
function hortifruti(): PedidoAssistido {
  return {
    ...criarPedidoAssistido('p', '2026-10-13', 1),
    setor: 'hortifruti',
    etapa: 'lista_hortifruti',
  };
}
describe('hortifruti com roteiro curto', () => {
  it('mostra o modelo solicitado, sem convite para perguntas nem campos de refeição', () => {
    expect(perguntarEtapaPedido(hortifruti())).toBe(
      '*Produtos do hortifruti*\n\nEscreva seu pedido do seu jeito, em uma mensagem ou em várias linhas.\nExemplo: 2 kg de banana e 1 abacaxi.\n\nA loja conferirá produtos, quantidades, estoque e preço.\n\n*LISTA:* com o pedido completo corrige os produtos. *ATENDENTE* chama a loja.',
    );
  });
  it.each(['1', 'entrega', '2', 'retirada', 'retirada na loja', 'quero retirar no local'])(
    'aceita modalidade por número ou texto e só pergunta endereço para entrega: %s',
    (mensagem) => {
      const lista = avancarPedidoAssistido(hortifruti(), [], 'Banana: 2 kg', 2);
      const resultado = avancarPedidoAssistido(lista.pedido, [], mensagem, 3);
      expect(resultado.pedido.etapa).toBe(
        ['1', 'entrega'].includes(mensagem) ? 'endereco' : 'pagamento',
      );
      expect(resultado.pedido.estado).toBe('rascunho');
    },
  );
  it.each(['1', '2', '3', '4', 'PIX', 'DÉBITO', 'CRÉDITO', 'DINHEIRO'])(
    'encaminha imediatamente ao receber forma válida, com resumo completo e revisão humana: %s',
    (mensagem) => {
      let pedido = hortifruti();
      for (const texto of ['Banana: 2 kg\nAbacaxi: 1 un', '2'])
        pedido = avancarPedidoAssistido(pedido, [], texto, 2).pedido;
      const resultado = avancarPedidoAssistido(pedido, [], mensagem, 3);
      expect(resultado).toMatchObject({
        exigeHumano: true,
        pedido: { etapa: 'confirmacao', estado: 'aguardando_revisao' },
      });
      expect(validarPedidoAssistido(resultado.pedido)).toEqual(resultado.pedido);
      expect(resultado.texto).toContain('Banana: 2 kg\nAbacaxi: 1 un');
      expect(resultado.texto).toContain('Modalidade: retirada');
      expect(resultado.texto).toContain('pagamento a conferir');
      expect(resultado.texto).not.toContain('Confira o pedido');
      expect(resultado.texto).not.toContain('Alguma observação');
    },
  );
  it.each(['cartão', '5', 'amanhã', 'não sei'])(
    'não finaliza com pagamento indefinido: %s',
    (mensagem) => {
      const pedido = {
        ...hortifruti(),
        etapa: 'pagamento' as const,
        modalidade: 'retirada' as const,
        listaHortifruti: 'Banana: 2 kg',
      };
      expect(avancarPedidoAssistido(pedido, [], mensagem, 2).pedido).toMatchObject({
        estado: 'rascunho',
        etapa: 'pagamento',
        formaPagamento: null,
      });
    },
  );
  it.each(['lista', 'modalidade', 'endereco'])(
    'não encaminha snapshot de pagamento incompleto: %s',
    (faltante) => {
      const pedido = {
        ...hortifruti(),
        etapa: 'pagamento' as const,
        modalidade: faltante === 'modalidade' ? null : ('entrega' as const),
        listaHortifruti: faltante === 'lista' ? '' : 'Banana: 2 kg',
        endereco: faltante === 'endereco' ? '' : 'Rua Sintética, 10',
      };
      const resultado = avancarPedidoAssistido(pedido, [], '1', 2);
      expect(resultado.pedido.estado).toBe('rascunho');
      expect(resultado.pedido.etapa).toBe(faltante === 'lista' ? 'lista_hortifruti' : faltante);
    },
  );
  it('corrige a lista na etapa de pagamento antes de finalizar', () => {
    const pedido = {
      ...hortifruti(),
      etapa: 'pagamento' as const,
      modalidade: 'retirada' as const,
      listaHortifruti: 'Banana: 2 kg',
    };
    const corrigido = avancarPedidoAssistido(
      pedido,
      [],
      'LISTA: Banana: 1 kg\nAbacaxi: 1 un',
      2,
    ).pedido;
    expect(corrigido).toMatchObject({
      listaHortifruti: 'Banana: 1 kg\nAbacaxi: 1 un',
      estado: 'rascunho',
      etapa: 'modalidade',
    });
  });
  it('preserva observação local e restrição antes de qualquer finalização', () => {
    const pedido = {
      ...hortifruti(),
      etapa: 'pagamento' as const,
      modalidade: 'retirada' as const,
      listaHortifruti: 'Banana: 2 kg',
    };
    const anotado = avancarPedidoAssistido(pedido, [], 'observação: bananas maduras', 2).pedido;
    const restricao = avancarPedidoAssistido(anotado, [], 'Tenho alergia', 3);
    expect(restricao.exigeHumano).toBe(true);
    expect(restricao.pedido.estado).toBe('rascunho');
    expect(restricao.pedido.observacoes).toContain('bananas maduras');
    const final = avancarPedidoAssistido(anotado, [], 'dinheiro', 4);
    expect(final.texto).toContain('OBSERVAÇÕES GERAIS: observação: bananas maduras');
  });
  it('não finaliza rascunho anterior de observação/confirmacao pela atualização', () => {
    const anterior = {
      ...hortifruti(),
      etapa: 'observacao_pedido' as const,
      modalidade: 'retirada' as const,
      formaPagamento: 'pix' as const,
      listaHortifruti: 'Banana: 2 kg',
    };
    const proximo = avancarPedidoAssistido(anterior, [], 'sem observações', 2).pedido;
    expect(proximo).toMatchObject({ estado: 'rascunho', etapa: 'confirmacao' });
    expect(avancarPedidoAssistido(proximo, [], 'CONFIRMAR', 3).pedido.estado).toBe(
      'aguardando_revisao',
    );
  });
  it('troca entrega por retirada sem conservar endereço Consumer ou pedir rua', () => {
    const anterior = {
      ...hortifruti(),
      etapa: 'modalidade' as const,
      modalidade: 'entrega' as const,
      endereco: 'Rua Sintética, 10',
      enderecoCadastrado: { validaAteEmMs: 99999999, sessaoCanalId: 'sessao' },
      listaHortifruti: 'Banana: 2 kg',
    };
    const proximo = avancarPedidoAssistido(anterior, [], '2', 2).pedido;
    expect(proximo).toMatchObject({ etapa: 'pagamento', modalidade: 'retirada', endereco: '' });
    expect(proximo.enderecoCadastrado).toBeUndefined();
  });
  it.each([
    ['pagamento', 'LISTA: 2 kg Banana custa quanto'],
    ['endereco', 'LISTA: Banana: 2 kg qual o valor?'],
    ['modalidade', 'LISTA: Banana: 2 kg em estoque'],
    ['lista_hortifruti', 'LISTA: 2 kg Banana qual o preço'],
  ] as const)('dúvida em LISTA na etapa %s preserva lista e chama pessoa', (etapa, mensagem) => {
    const pedido = {
      ...hortifruti(),
      etapa,
      modalidade: 'entrega' as const,
      listaHortifruti: 'Abacaxi: 1 un',
    };
    const resultado = avancarPedidoAssistido(pedido, [], mensagem, 2);
    expect(resultado).toMatchObject({
      exigeHumano: true,
      pedido: { listaHortifruti: 'Abacaxi: 1 un', estado: 'rascunho', etapa },
    });
  });
  it.each(['3', 'LOCAL'])(
    'não aceita modalidade fora das duas opções do hortifruti: %s',
    (mensagem) => {
      const pedido = {
        ...hortifruti(),
        etapa: 'modalidade' as const,
        listaHortifruti: 'Banana: 2 kg',
      };
      expect(avancarPedidoAssistido(pedido, [], mensagem, 2).pedido).toMatchObject({
        etapa: 'modalidade',
        modalidade: null,
        estado: 'rascunho',
      });
      const restaurante = {
        ...criarPedidoAssistido('r', '2026-10-13', 1),
        etapa: 'modalidade' as const,
      };
      expect(avancarPedidoAssistido(restaurante, [], mensagem, 2).pedido.modalidade).toBe('local');
    },
  );
});
describe('pedido literal sem loop de quantidade/unidade', () => {
  it.each([
    'x'.repeat(2001),
    '5 bananas\u0000',
    'quero minhas dívidas',
    '2 dívidas',
    'quero saldo',
    'quero extrato',
    'quero CPF',
    '1 e 2',
  ])(
    'classificador inicial não lança nem transforma dado financeiro/ruído em pedido: %s',
    (texto) => {
      expect(possuiSolicitacaoLivrePedido(texto)).toBe(false);
    },
  );
  it('solicitação inicial fora do limite ou com dúvida não desaparece ao escolher setor', () => {
    for (const solicitacaoInicial of ['bananas\n'.repeat(31), '5 bananas qual o preço?']) {
      const atual = {
        ...criarPedidoAssistido('i', '2026-10-13', 1),
        setor: 'a_definir' as const,
        etapa: 'setor' as const,
        solicitacaoInicial,
      };
      const resultado = avancarPedidoAssistido(atual, [], '2', 2).pedido;
      expect(resultado.solicitacaoInicial).toBe(solicitacaoInicial);
      expect(resultado.listaHortifruti).toBeUndefined();
    }
  });
  it('ruído anterior e LISTA:ok não contaminam ou apagam a lista válida', () => {
    const ruido = avancarPedidoAssistido(hortifruti(), [], 'ok', 2).pedido;
    const lista = avancarPedidoAssistido(ruido, [], 'bananas', 3).pedido;
    expect(lista.listaHortifruti).toBe('bananas');
    expect(avancarPedidoAssistido(lista, [], 'LISTA:ok', 4).pedido.listaHortifruti).toBe('bananas');
  });
  it.each([
    '1',
    '2',
    '4',
    '5',
    'MAIS',
    'ok',
    '...',
    'PIX',
    'DINHEIRO',
    '2kg',
    'nenhum',
    'sem nada',
    'SEM OBSERVAÇÃO',
    'SEM OBSERVAÇÕES',
    'não tenho',
    'vazio',
    'vazia',
  ])('não transforma comando, pagamento ou ruído isolado em produto: %s', (mensagem) => {
    expect(listaHortifrutiRecebida(mensagem)).toBe(false);
    expect(
      avancarPedidoAssistido(hortifruti(), [], mensagem, 2).pedido.listaHortifruti,
    ).toBeUndefined();
    const atual = { ...hortifruti(), etapa: 'modalidade' as const, listaHortifruti: 'bananas' };
    const proximo = avancarPedidoAssistido(atual, [], mensagem, 2).pedido;
    expect(proximo.listaHortifruti).toBe('bananas');
    expect(proximo.estado).toBe('rascunho');
  });
  it.each([
    '6 bananas, repolho pequeno, 6 laranjas e salsa',
    '6bananas prata\n6 bananas da terra\nchicória\n1abacate',
    'quero banana e um repolho pequeno',
    'Banana: 2',
    'bananas maduras 🍌 e salsa',
  ])('aceita texto como escrito e encaminha após modalidade/pagamento: %s', (mensagem) => {
    const lista = avancarPedidoAssistido(hortifruti(), [], mensagem, 2);
    expect(lista).toMatchObject({
      exigeHumano: false,
      pedido: { etapa: 'modalidade', listaHortifruti: mensagem },
    });
    const retirada = avancarPedidoAssistido(lista.pedido, [], '2', 3);
    expect(retirada.pedido.listaHortifruti).toBe(mensagem);
    expect(retirada.pedido.etapa).toBe('pagamento');
    const final = avancarPedidoAssistido(retirada.pedido, [], 'PIX', 4);
    expect(final.pedido.estado).toBe('aguardando_revisao');
    expect(validarPedidoAssistido(final.pedido)).toEqual(final.pedido);
    expect(final.texto).toContain(mensagem);
  });
  it.each(['entrega', '1', 'retirada', '2', 'vou buscar'])(
    'aproveita texto do rascunho antigo sem unidade ao responder %s',
    (mensagem) => {
      const atual = { ...hortifruti(), listaHortifruti: 'Banana e repolho pequeno' };
      const proximo = avancarPedidoAssistido(atual, [], mensagem, 2).pedido;
      expect(proximo.listaHortifruti).toBe(atual.listaHortifruti);
      expect(proximo.etapa).toBe(['entrega', '1'].includes(mensagem) ? 'endereco' : 'pagamento');
    },
  );
  it('FINALIZAR sem produto não vira lista, mas aceita finalizar texto anterior livre', () => {
    const vazio = avancarPedidoAssistido(hortifruti(), [], 'FINALIZAR', 2).pedido;
    expect(vazio.etapa).toBe('lista_hortifruti');
    expect(vazio.listaHortifruti).toBeUndefined();
    expect(
      avancarPedidoAssistido({ ...hortifruti(), listaHortifruti: 'bananas' }, [], 'FINALIZAR', 2)
        .pedido.etapa,
    ).toBe('modalidade');
  });
  it('não perde produto novo numa mensagem que também repete uma linha já anotada', () => {
    const pedido = { ...hortifruti(), listaHortifruti: 'bananas', etapa: 'modalidade' as const };
    const proximo = avancarPedidoAssistido(pedido, [], 'bananas\nrepolho pequeno', 2).pedido;
    expect(proximo.listaHortifruti).toBe('bananas\nrepolho pequeno');
  });
  it.each(['', '   ', '\n', 'x\n'.repeat(31)])(
    'texto vazio ou excedente não autoriza revisão: %s',
    (mensagem) => {
      expect(listaHortifrutiRecebida(mensagem)).toBe(false);
      const pedido = {
        ...hortifruti(),
        listaHortifruti: mensagem,
        modalidade: 'retirada' as const,
        formaPagamento: 'pix' as const,
        estado: 'aprovado' as const,
      };
      expect(() => validarPedidoAssistido(pedido)).toThrow();
    },
  );
});
