import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MensagemSaidaAtendimento } from '@contracts/index';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import type { MensagemWhatsappRecebida } from '@infrastructure/whatsapp';
import { FalhaWhatsappWeb } from '@infrastructure/whatsapp';
import { describe, expect, it, vi } from 'vitest';
import { AtendimentoWhatsapp } from './atendimento-whatsapp';

class CanalWhatsappTeste {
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

describe('AtendimentoWhatsapp', () => {
  it('persiste menu e cardápio com legenda para o mesmo chat LID sem duplicação', async () => {
    await comAtendimento(async (atendimento, canal, persistencia, registrarFalha) => {
      await persistencia.salvarConfiguracao('loja-teste', {
        menu: { nomeLoja: 'Loja de teste', saudacao: 'Bom dia!' },
        cardapioTexto: 'Pratos do dia',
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
});
