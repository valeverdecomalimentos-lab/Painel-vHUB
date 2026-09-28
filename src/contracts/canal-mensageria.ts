import { err, ok, type Result } from '@shared/result';
import { z } from 'zod';

const identificadorSchema = z.string().trim().min(1).max(160);

const conteudoMensagemSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('texto'), texto: z.string().trim().min(1).max(4_096) }).strict(),
  z
    .object({
      tipo: z.literal('midia_nao_processada'),
      categoria: z.enum(['audio', 'documento', 'imagem', 'video', 'outro']),
    })
    .strict(),
]);

export const eventoMensagemRecebidaSchema = z
  .object({
    versao: z.literal(1),
    canal: z.literal('whatsapp_web'),
    lojaId: identificadorSchema,
    contatoId: identificadorSchema,
    correlacao: identificadorSchema,
    direcao: z.enum(['recebida', 'propria']),
    recebidaEmMs: z.number().int().nonnegative(),
    conteudo: conteudoMensagemSchema,
  })
  .strict();

export type EventoMensagemRecebida = z.infer<typeof eventoMensagemRecebidaSchema>;

export type ErroContratoMensageria = Readonly<{
  codigo: 'EVENTO_MENSAGERIA_INVALIDO';
  mensagem: string;
}>;

export function validarEventoMensagemRecebida(
  valor: unknown,
): Result<EventoMensagemRecebida, ErroContratoMensageria> {
  const resultado = eventoMensagemRecebidaSchema.safeParse(valor);
  if (resultado.success) return ok(resultado.data);
  return err({
    codigo: 'EVENTO_MENSAGERIA_INVALIDO',
    mensagem: 'O evento recebido do canal não atende ao contrato versão 1.',
  });
}

export type MensagemSaidaAtendimento = Readonly<{
  versao: 1;
  idempotencia: string;
  lojaId: string;
  contatoId: string;
  correlacaoOrigem: string;
  finalidade: 'atendimento_solicitado';
  criadaEmMs: number;
  conteudo:
    | Readonly<{ tipo: 'texto'; texto: string }>
    | Readonly<{ tipo: 'imagem'; arquivoId: string; legenda?: string }>;
}>;

export type EstadoCanalMensageria =
  'desconectado' | 'aguardando_qr' | 'conectando' | 'pronto' | 'pausado' | 'falhou';

export interface CanalMensageria {
  consultarEstado(lojaId: string): Promise<EstadoCanalMensageria>;
  enviar(mensagem: MensagemSaidaAtendimento): Promise<Result<void, ErroEnvioMensageria>>;
}

export type ErroEnvioMensageria = Readonly<{
  codigo: 'CANAL_INDISPONIVEL' | 'SESSAO_INVALIDA' | 'RESULTADO_INDETERMINADO';
  mensagem: string;
  permiteNovaTentativaAutomatica: false;
}>;
