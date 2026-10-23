import { err, ok, type Result } from '@shared/result';
import { z } from 'zod';

const identificadorSchema = z.string().trim().min(1).max(160);
const chaveIdempotenciaSchema = z.string().trim().min(1).max(360);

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
    observadaEmMs: z.number().int().nonnegative().optional(),
    sequenciaRecepcao: z.number().int().positive().optional(),
    conteudo: conteudoMensagemSchema,
  })
  .strict();

export type EventoMensagemRecebida = z.infer<typeof eventoMensagemRecebidaSchema>;
export function instanteRecepcaoAtendimento(
  evento: Pick<EventoMensagemRecebida, 'observadaEmMs' | 'recebidaEmMs'>,
): number {
  return evento.observadaEmMs ?? evento.recebidaEmMs;
}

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

export const mensagemSaidaAtendimentoSchema = z
  .object({
    versao: z.literal(1),
    idempotencia: chaveIdempotenciaSchema,
    lojaId: identificadorSchema,
    contatoId: identificadorSchema,
    correlacaoOrigem: identificadorSchema,
    finalidade: z.enum(['atendimento_solicitado', 'confirmacao_preferencia']),
    criadaEmMs: z.number().int().nonnegative(),
    validaAteEmMs: z.number().int().positive().optional(),
    sessaoCanalId: identificadorSchema.optional(),
    geracaoConversa: z.number().int().nonnegative().optional(),
    sequenciaContexto: z.number().int().positive().optional(),
    assinaturaContexto: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    conteudo: z.discriminatedUnion('tipo', [
      z.object({ tipo: z.literal('texto'), texto: z.string().trim().min(1).max(4_096) }).strict(),
      z
        .object({
          tipo: z.literal('imagem'),
          arquivoId: identificadorSchema,
          legenda: z.string().trim().max(1_024).optional(),
        })
        .strict(),
    ]),
  })
  .strict();

export type MensagemSaidaAtendimento = z.infer<typeof mensagemSaidaAtendimentoSchema>;

export type EstadoCanalMensageria =
  'desconectado' | 'aguardando_qr' | 'conectando' | 'pronto' | 'pausado' | 'falhou';

export interface CanalMensageria {
  consultarEstado(lojaId: string): Promise<EstadoCanalMensageria>;
  enviar(
    mensagem: MensagemSaidaAtendimento,
  ): Promise<Result<ComprovanteEnvioMensageria, ErroEnvioMensageria>>;
}

export type ComprovanteEnvioMensageria = Readonly<{
  resultado: 'aceito_pelo_adapter';
  aceitoEmMs: number;
  identificadorExterno?: string;
}>;

export type ErroEnvioMensageria = Readonly<{
  codigo:
    | 'CANAL_INDISPONIVEL'
    | 'SESSAO_INVALIDA'
    | 'FALHA_PERMANENTE'
    | 'RESULTADO_INDETERMINADO'
    | 'REAUTENTICACAO_REQUERIDA';
  mensagem: string;
  permiteNovaTentativaAutomatica: false;
}>;
