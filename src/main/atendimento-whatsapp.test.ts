import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MensagemSaidaAtendimento } from '@contracts/index';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import type { MensagemWhatsappRecebida } from '@infrastructure/whatsapp';
import { FalhaWhatsappWeb } from '@infrastructure/whatsapp';
import { describe, expect, it, vi } from 'vitest';
import { AtendimentoWhatsapp } from './atendimento-whatsapp';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import type { ConsultaFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';
import type { MensagemWhatsappHumana } from '@infrastructure/whatsapp/mensagem-recebida-whatsapp';
import { OrigemSaidasWhatsapp } from '@infrastructure/whatsapp/origem-saidas-whatsapp';

class CanalWhatsappTeste {
  readonly origem = new OrigemSaidasWhatsapp();
  private humano: ((mensagem: MensagemWhatsappHumana) => Promise<void>) | null = null;
  observarMensagensHumanas(receber: (mensagem: MensagemWhatsappHumana) => Promise<void>) {
    this.humano = receber;
    return () => {
      this.humano = null;
    };
  }
  aguardarIntervencoesHumanas() {
    return this.origem.aguardar();
  }
  emitirHumana(mensagem: MensagemWhatsappHumana) {
    return this.origem.observar(
      mensagem.correlacao,
      () => this.humano?.(mensagem) ?? Promise.resolve(),
    );
  }
  readonly enviarMensagemAtendimento = vi.fn((_mensagem: MensagemSaidaAtendimento) =>
    Promise.resolve({ identificadorExterno: 'saida-1' }),
  );
  private observador: ((mensagem: MensagemWhatsappRecebida) => void) | null = null;

  observarMensagens(observador: (mensagem: MensagemWhatsappRecebida) => void): () => void {
    this.observador = observador;
    return () => {
      this.observador = null;
    };
  }

  emitir(mensagem: MensagemWhatsappRecebida): void {
    this.observador?.(mensagem);
  }
}

async function comAtendimento(
  executar: (
    atendimento: AtendimentoWhatsapp,
    canal: CanalWhatsappTeste,
    persistencia: PersistenciaAtendimentoSqlite,
    registrarFalha: ReturnType<typeof vi.fn>,
  ) => Promise<void>,
  limiteFila?: number,
  consultarFinanceiro?: ConsultaFinanceiraAtendimento,
): Promise<void> {
  const diretorio = await mkdtemp(join(tmpdir(), 'vhub-atendimento-whatsapp-'));
  const persistencia = new PersistenciaAtendimentoSqlite(join(diretorio, 'atendimento.sqlite'), [
    { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
  ]);
  const registrarFalha = vi.fn();
  try {
    await executar(
      new AtendimentoWhatsapp(persistencia, {
        registrarFalha,
        ...(limiteFila === undefined ? {} : { limiteFila }),
        ...(consultarFinanceiro === undefined ? {} : { consultarFinanceiro }),
      }),
      new CanalWhatsappTeste(),
      persistencia,
      registrarFalha,
    );
  } finally {
    persistencia.fechar();
    await rm(diretorio, { recursive: true, force: true });
  }
}

const MENSAGEM: MensagemWhatsappRecebida = {
  contatoId: '5531999999999',
  conteudo: { tipo: 'texto', texto: 'Olá' },
  correlacao: 'entrada-1',
  recebidaEmMs: 1_700_000_000_000,
};

it('não responde à entrada anterior à retomada que aguardava outro envio na fila', async () => {
  await comAtendimento(async (atendimento, canal, persistencia) => {
    await persistencia.executar((t) =>
      t.salvarConversa('loja-teste', MENSAGEM.contatoId, {
        estado: 'aguardando_humano',
        ultimaInteracaoEmMs: MENSAGEM.recebidaEmMs,
      }),
    );
    let liberarEnvio!: () => void;
    const envioPendente = new Promise<void>((resolve) => {
      liberarEnvio = resolve;
    });
    canal.enviarMensagemAtendimento.mockImplementationOnce(async () => {
      await envioPendente;
      return { identificadorExterno: 'outro-envio' };
    });
    atendimento.observar(canal, 'loja-teste');
    canal.emitir({ ...MENSAGEM, contatoId: '5511888888888', correlacao: 'outro-contato' });
    await vi.waitFor(() => {
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
    });
    canal.emitir({ ...MENSAGEM, correlacao: 'entrada-em-fila' });
    const marco = await persistencia.retomarConversa('loja-teste', {
      contatoId: MENSAGEM.contatoId,
      ultimaInteracaoEmMs: MENSAGEM.recebidaEmMs,
      confirmado: true,
    });
    liberarEnvio();
    canal.emitir({
      ...MENSAGEM,
      correlacao: 'entrada-depois',
      recebidaEmMs: marco.retomadaEmMs + 1000,
    });
    await atendimento.encerrar();
    expect(canal.enviarMensagemAtendimento).toHaveBeenCalledTimes(2);
    expect(canal.enviarMensagemAtendimento.mock.calls[1]?.[0].correlacaoOrigem).toBe(
      'entrada-depois',
    );
    expect(await persistencia.reservarMensagem('loja-teste', 'entrada-em-fila')).toBeUndefined();
  });
});

describe('AtendimentoWhatsapp', () => {
  it('prepara a impressão antes da entrada e executa só após persistir e enviar a resposta', async () => {
    await comAtendimento(async (_atendimento, canal, persistencia) => {
      const registrarFalha = vi.fn<(codigo: string) => void>();
      const ordem: string[] = [];
      const preparar = vi.fn(() => {
        ordem.push('preparar');
        return Promise.resolve(async () => {
          ordem.push('imprimir');
          expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
          await expect(
            persistencia.executar((t) =>
              t.reservarEvento({
                versao: 1,
                canal: 'whatsapp_web',
                lojaId: 'loja-teste',
                ...MENSAGEM,
                direcao: 'recebida',
              }),
            ),
          ).resolves.toEqual({ ok: true, value: 'duplicado' });
          const aviso = await persistencia.executar((t) =>
            t.enfileirarMensagem({
              versao: 1,
              lojaId: 'loja-teste',
              contatoId: MENSAGEM.contatoId,
              correlacaoOrigem: 'producao-automatica',
              idempotencia: 'aviso-producao-automatico',
              finalidade: 'atendimento_solicitado',
              criadaEmMs: Date.now(),
              conteudo: { tipo: 'texto', texto: 'Pedido encaminhado para produção.' },
            }),
          );
          expect(aviso.ok).toBe(true);
          return 'producao-automatica';
        });
      });
      const atendimento = new AtendimentoWhatsapp(persistencia, {
        registrarFalha: (codigo) => {
          registrarFalha(codigo);
        },
        prepararImpressaoAutomatica: preparar,
      });
      atendimento.observar(canal, 'loja-teste');
      canal.emitir(MENSAGEM);
      await atendimento.encerrar();
      expect(preparar).toHaveBeenCalledWith('loja-teste', MENSAGEM.contatoId);
      expect(ordem).toEqual(['preparar', 'imprimir']);
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledTimes(2);
      expect(canal.enviarMensagemAtendimento.mock.calls[1]?.[0].correlacaoOrigem).toBe(
        'producao-automatica',
      );
      expect(registrarFalha).not.toHaveBeenCalled();
    });
  });

  it('preserva falha do aviso de produção e libera a fila para a próxima mensagem', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      vi.spyOn(persistencia, 'reservarMensagem').mockRejectedValueOnce(new Error('Aviso falhou'));
      await expect(
        atendimento.enviarAvisoProducao(canal, 'loja-teste', 'aviso-producao'),
      ).rejects.toThrow('Aviso falhou');
      atendimento.observar(canal, 'loja-teste');
      canal.emitir(MENSAGEM);
      await atendimento.encerrar();
      expect(registrarFalha).toHaveBeenCalledWith('FALHA_PROCESSAMENTO_ATENDIMENTO');
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
    });
  });
  it('encerra só depois de persistir intervenção retida durante envio em andamento', async () => {
    await comAtendimento(async (atendimento, canal, persistencia) => {
      let liberar!: (valor: string) => void;
      const pendente = new Promise<string>((resolve) => {
        liberar = resolve;
      });
      canal.enviarMensagemAtendimento.mockImplementationOnce(() =>
        canal.origem.enviar(() => pendente).then(() => ({ identificadorExterno: 'bot' })),
      );
      atendimento.observar(canal, 'loja-teste');
      canal.emitir(MENSAGEM);
      await vi.waitFor(() => {
        expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      });
      await canal.emitirHumana({ contatoId: MENSAGEM.contatoId, correlacao: 'humano' });
      const encerramento = atendimento.encerrar();
      liberar('bot');
      await encerramento;
      expect(
        await persistencia.executar((t) =>
          t.automacaoTemporariamentePausada!('loja-teste', MENSAGEM.contatoId),
        ),
      ).toMatchObject({ value: true });
    });
  });
  it('observa intervenção durante consulta em voo e bloqueia resultado antes da resposta', async () => {
    let liberar!: () => void;
    const consulta = vi.fn(
      () =>
        new Promise<{ texto: string; exigeHumano: boolean }>((resolve) => {
          liberar = () => {
            resolve({ texto: 'Saldo sintético', exigeHumano: false });
          };
        }),
    );
    await comAtendimento(
      async (atendimento, canal, persistencia) => {
        atendimento.observar(canal, 'loja-teste');
        canal.emitir({ ...MENSAGEM, conteudo: { tipo: 'texto', texto: 'saldo' } });
        await vi.waitFor(() => {
          expect(consulta).toHaveBeenCalledOnce();
        });
        const registrar = vi.spyOn(persistencia, 'registrarMensagemHumana');
        const intervencao = canal.emitirHumana({
          contatoId: MENSAGEM.contatoId,
          correlacao: 'humano',
        });
        await vi.waitFor(() => {
          expect(registrar).toHaveBeenCalledOnce();
        });
        liberar();
        await intervencao;
        await atendimento.encerrar();
        expect(canal.enviarMensagemAtendimento).not.toHaveBeenCalled();
      },
      undefined,
      consulta,
    );
  });
  it('retomada manual preserva o handoff e responde só à próxima entrada com saudação/menu', async () => {
    await comAtendimento(async (atendimento, canal, persistencia) => {
      await persistencia.executar((t) =>
        t.salvarConversa('loja-teste', MENSAGEM.contatoId, {
          estado: 'aguardando_humano',
          ultimaInteracaoEmMs: MENSAGEM.recebidaEmMs,
        }),
      );
      await persistencia.retomarConversa('loja-teste', {
        contatoId: MENSAGEM.contatoId,
        ultimaInteracaoEmMs: MENSAGEM.recebidaEmMs,
        confirmado: true,
      });
      expect(canal.enviarMensagemAtendimento).not.toHaveBeenCalled();
      atendimento.observar(canal, 'loja-teste');
      canal.emitir({ ...MENSAGEM, recebidaEmMs: Date.now() + 1000, correlacao: 'nova-entrada' });
      await atendimento.encerrar();
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      expect(canal.enviarMensagemAtendimento.mock.calls[0]?.[0].conteudo).toMatchObject({
        tipo: 'texto',
        texto: expect.stringContaining('1 - Cardápio'),
      });
    });
  });
  it('bloqueia resposta financeira que venceu antes de reservar a saída', async () => {
    const consultar = vi.fn().mockResolvedValue({
      texto: 'Saldo Consumer',
      exigeHumano: false,
      validaAteEmMs: Date.now() - 1,
    });
    await comAtendimento(
      async (atendimento, canal, persistencia, registrarFalha) => {
        atendimento.observar(canal, 'loja-teste');
        canal.emitir({ ...MENSAGEM, conteudo: { tipo: 'texto', texto: 'saldo' } });
        await atendimento.encerrar();
        expect(consultar).toHaveBeenCalledOnce();
        expect(canal.enviarMensagemAtendimento).not.toHaveBeenCalled();
        expect(registrarFalha).toHaveBeenCalledWith('FALHA_PROCESSAMENTO_ATENDIMENTO');
        expect(
          await persistencia.reservarMensagem('loja-teste', MENSAGEM.correlacao),
        ).toBeUndefined();
      },
      undefined,
      consultar,
    );
  });
  it('persistência elimina duplicidade de consulta e preserva vínculo da sessão na saída', async () => {
    const consultar = vi.fn().mockResolvedValue({
      texto: 'Compra nº 21 — R$ 10,00',
      exigeHumano: false,
      validaAteEmMs: Date.now() + 60000,
      sessaoCanalId: 'sessao-teste:1',
    });
    await comAtendimento(
      async (atendimento, canal) => {
        atendimento.observar(canal, 'loja-teste');
        const entrada = {
          ...MENSAGEM,
          conteudo: { tipo: 'texto' as const, texto: 'últimas compras' },
        };
        canal.emitir(entrada);
        canal.emitir(entrada);
        await atendimento.encerrar();
        expect(consultar).toHaveBeenCalledOnce();
        expect(canal.enviarMensagemAtendimento).toHaveBeenCalledTimes(1);
        expect(canal.enviarMensagemAtendimento.mock.calls[0]?.[0]).toMatchObject({
          contatoId: MENSAGEM.contatoId,
          sessaoCanalId: 'sessao-teste:1',
        });
      },
      undefined,
      consultar,
    );
  });
  it('persiste menu e cardápio com legenda para o mesmo chat LID sem duplicação', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      await persistencia.salvarConfiguracao('loja-teste', {
        menu: { nomeLoja: 'Loja de teste', saudacao: 'Bom dia!' },
        cardapioTexto: 'Pratos do dia',
        publicacaoCardapio: { data: dataOperacionalAtendimento(Date.now()), opcoesPedidos: '' },
        cardapioImagem: {
          arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
          nomeArquivo: 'cardapio.png',
        },
      });
      atendimento.observar(canal, 'loja-teste');
      const entrada = { ...MENSAGEM, contatoId: '123456789012@lid' };
      canal.emitir(entrada);
      canal.emitir(entrada);
      canal.emitir({
        ...entrada,
        correlacao: 'entrada-cardapio',
        recebidaEmMs: entrada.recebidaEmMs + 1_000,
        conteudo: { tipo: 'texto', texto: '1' },
      });
      await atendimento.encerrar();
      expect(registrarFalha).not.toHaveBeenCalled();
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledTimes(2);
      expect(canal.enviarMensagemAtendimento.mock.calls[0]?.[0]).toMatchObject({
        contatoId: entrada.contatoId,
        conteudo: { texto: expect.stringContaining('Bom dia!') },
      });
      expect(canal.enviarMensagemAtendimento.mock.calls[1]?.[0]).toMatchObject({
        contatoId: entrada.contatoId,
        conteudo: { tipo: 'imagem', legenda: 'Pratos do dia' },
      });
      expect(await persistencia.reservarMensagem('loja-teste', 'entrada-cardapio')).toBeUndefined();
    });
  });
  it('persiste, reserva e envia uma única resposta para a entrada', async () => {
    await comAtendimento(async (atendimento, canal) => {
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);
      canal.emitir(MENSAGEM);
      await atendimento.encerrar();

      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledWith(
        expect.objectContaining({
          contatoId: '5531999999999',
          conteudo: expect.objectContaining({
            tipo: 'texto',
            texto: expect.stringContaining('1 -'),
          }),
        }),
        expect.any(Function),
      );
    });
  });

  it('marca resultado indeterminado e não tenta novamente após falha', async () => {
    await comAtendimento(async (atendimento, canal, persistencia) => {
      canal.enviarMensagemAtendimento.mockRejectedValueOnce(new Error('falha externa'));
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);
      await atendimento.encerrar();
      canal.emitir(MENSAGEM);
      await atendimento.encerrar();

      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      await expect(
        persistencia.reservarMensagem('loja-teste', 'entrada-1'),
      ).resolves.toBeUndefined();
    });
  });

  it('distingue falha comprovadamente anterior ao envio', async () => {
    await comAtendimento(async (atendimento, canal, persistencia) => {
      const concluir = vi.spyOn(persistencia, 'concluirMensagem');
      canal.enviarMensagemAtendimento.mockRejectedValueOnce(
        new FalhaWhatsappWeb('ENVIO_EM_ANDAMENTO', 'Envio manual em andamento.'),
      );
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);
      await atendimento.encerrar();

      expect(concluir).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ estado: 'falha_confirmada' }),
      );
    });
  });

  it('registra falha interna sem deixar a fila rejeitada', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      vi.spyOn(persistencia, 'reservarMensagem').mockRejectedValueOnce(new Error('banco fechado'));
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);

      await expect(atendimento.encerrar()).resolves.toBeUndefined();
      expect(registrarFalha).toHaveBeenCalledWith('FALHA_PROCESSAMENTO_ATENDIMENTO');
    });
  });

  it('registra falha quando a transação de entrada não pode ser concluída', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      vi.spyOn(persistencia, 'executar').mockResolvedValueOnce({
        ok: false,
        error: {
          codigo: 'TRANSACAO_ATENDIMENTO_FALHOU',
          mensagem: 'Falha local.',
          recuperavel: true,
        },
      });
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);

      await expect(atendimento.encerrar()).resolves.toBeUndefined();
      expect(registrarFalha).toHaveBeenCalledWith('FALHA_PROCESSAMENTO_ATENDIMENTO');
      expect(canal.enviarMensagemAtendimento).not.toHaveBeenCalled();
    });
  });

  it('registra falha de persistência depois do efeito sem tentar novo envio', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      vi.spyOn(persistencia, 'concluirMensagem').mockRejectedValueOnce(
        new Error('comprovante não persistido'),
      );
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);

      await expect(atendimento.encerrar()).resolves.toBeUndefined();
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      expect(registrarFalha).toHaveBeenCalledWith('FALHA_PROCESSAMENTO_ATENDIMENTO');
    });
  });

  it('limita a fila em memória e registra backpressure', async () => {
    await comAtendimento(async (atendimento, canal, _persistencia, registrarFalha) => {
      let concluirEnvio: ((valor: { identificadorExterno: string }) => void) | undefined;
      canal.enviarMensagemAtendimento.mockReturnValueOnce(
        new Promise((resolve) => {
          concluirEnvio = resolve;
        }),
      );
      atendimento.observar(canal, 'loja-teste');

      canal.emitir(MENSAGEM);
      canal.emitir({ ...MENSAGEM, correlacao: 'entrada-2' });
      await vi.waitFor(() => {
        expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      });
      concluirEnvio?.({ identificadorExterno: 'saida-1' });
      await atendimento.encerrar();

      expect(registrarFalha).toHaveBeenCalledWith('FILA_ATENDIMENTO_CHEIA');
      expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
    }, 1);
  });
  it('conserva PARAR mesmo com fila cheia e não libera divulgação após mensagem posterior', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      const conclusoes = vi.spyOn(persistencia, 'concluirMensagem');
      let concluir: ((valor: { identificadorExterno: string }) => void) | undefined;
      canal.enviarMensagemAtendimento.mockReturnValueOnce(
        new Promise((resolve) => {
          concluir = resolve;
        }),
      );
      atendimento.observar(canal, 'loja-teste');
      canal.emitir(MENSAGEM);
      await vi.waitFor(() => {
        expect(canal.enviarMensagemAtendimento).toHaveBeenCalledOnce();
      });
      canal.emitir({
        ...MENSAGEM,
        correlacao: 'recusa-na-saturacao',
        conteudo: { tipo: 'texto', texto: 'PARAR' },
      });
      await vi.waitFor(async () => {
        expect((await persistencia.bloqueiosCampanhas('loja-teste')).has(MENSAGEM.contatoId)).toBe(
          true,
        );
      });
      expect(registrarFalha).toHaveBeenCalledWith('FILA_ATENDIMENTO_CHEIA');
      concluir?.({ identificadorExterno: 'saida-1' });
      await vi.waitFor(() => {
        expect(conclusoes).toHaveBeenCalledOnce();
      });
      canal.emitir({
        ...MENSAGEM,
        correlacao: 'entrada-apos-recusa',
        conteudo: { tipo: 'texto', texto: 'MENU' },
      });
      await vi.waitFor(() => {
        expect(canal.enviarMensagemAtendimento).toHaveBeenCalledTimes(2);
      });
      await atendimento.encerrar();
      expect((await persistencia.bloqueiosCampanhas('loja-teste')).has(MENSAGEM.contatoId)).toBe(
        true,
      );
    }, 1);
  });
});
