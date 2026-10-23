import { z } from 'zod';
import type { ResultadoOperacao } from './operacoes-integracoes';

export const CAMPANHAS_CONSULTAR = 'campanhas:consultar';
export const CAMPANHA_PREPARAR = 'campanhas:preparar';
export const CAMPANHA_TESTAR = 'campanhas:testar';
export const CAMPANHA_COMANDAR = 'campanhas:comandar';

const id = z.uuid();
const estado = z.enum(['rascunho', 'pronta', 'em_execucao', 'pausada', 'cancelada', 'concluida']);
const teste = z.enum(['pendente', 'enviando', 'aceito', 'falha', 'indeterminado']);
const preparacao = z
  .object({
    titulo: z.string().trim().min(1).max(80),
    mensagem: z.string().trim().min(1).max(900),
    clienteIds: z.array(z.number().int().positive()).min(1).max(10_000),
    intervaloSegundos: z.number().min(0.1).max(120),
    telefoneTeste: z.string().trim().min(10).max(30),
    arquivoId: z
      .string()
      .regex(/^[a-f\d-]{36}\.(?:png|jpe?g|webp)$/u)
      .optional(),
  })
  .strict();
const referencia = z.object({ id, versao: z.number().int().positive() }).strict();
const comando = referencia
  .extend({
    acao: z.enum(['iniciar', 'pausar', 'retomar', 'cancelar']),
    confirmado: z.literal(true),
  })
  .strict();
const resumo = z
  .object({
    id,
    titulo: z.string(),
    estado,
    versao: z.number().int().positive(),
    total: z.number().int(),
    pendentes: z.number().int(),
    aceitos: z.number().int(),
    falhas: z.number().int(),
    indeterminados: z.number().int(),
    bloqueados: z.number().int(),
    cancelados: z.number().int(),
    testeEstado: teste,
    telefoneTesteMascarado: z.string(),
    previa: z.string(),
    intervaloSegundos: z.number(),
    expiraEmMs: z.number().nullable(),
    aviso: z.string().nullable(),
    resultados: z.array(
      z
        .object({
          clienteId: z.number().int().positive(),
          nome: z.string(),
          telefoneMascarado: z.string(),
          estado: z.string(),
          motivo: z.string().nullable(),
        })
        .strict(),
    ),
  })
  .strict();
const publico = z
  .object({
    clienteId: z.number().int().positive(),
    nome: z.string(),
    telefoneMascarado: z.string(),
    bloqueio: z.string().nullable(),
  })
  .strict();
const painel = z
  .object({
    destinatarios: z.array(publico),
    campanhas: z.array(resumo),
    fonte: z.string(),
    operadorAtual: z.string(),
    fonteVigente: z.boolean(),
    whatsappPronto: z.boolean(),
  })
  .strict();
export type EntradaPreparacaoCampanha = z.infer<typeof preparacao>;
export type ReferenciaCampanha = z.infer<typeof referencia>;
export type ComandoCampanha = z.infer<typeof comando>;
export type ResumoCampanha = z.infer<typeof resumo>;
export type PublicoCampanha = z.infer<typeof publico>;
export type PainelCampanhas = z.infer<typeof painel>;
export type ApiCampanhas = Readonly<{
  consultar: () => Promise<ResultadoOperacao<PainelCampanhas>>;
  preparar: (entrada: EntradaPreparacaoCampanha) => Promise<ResultadoOperacao<ResumoCampanha>>;
  testar: (entrada: ReferenciaCampanha) => Promise<ResultadoOperacao<ResumoCampanha>>;
  comandar: (entrada: ComandoCampanha) => Promise<ResultadoOperacao<ResumoCampanha>>;
}>;
export const validarPreparacaoCampanha = (valor: unknown): EntradaPreparacaoCampanha =>
  preparacao.parse(valor);
export const validarReferenciaCampanha = (valor: unknown): ReferenciaCampanha =>
  referencia.parse(valor);
export const validarComandoCampanha = (valor: unknown): ComandoCampanha => comando.parse(valor);
export function validarResultadoCampanha(
  valor: unknown,
  tipo: 'painel',
): ResultadoOperacao<PainelCampanhas>;
export function validarResultadoCampanha(
  valor: unknown,
  tipo: 'resumo',
): ResultadoOperacao<ResumoCampanha>;
export function validarResultadoCampanha(
  valor: unknown,
  tipo: 'painel' | 'resumo',
): ResultadoOperacao<PainelCampanhas | ResumoCampanha> {
  const schema = z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), valor: tipo === 'painel' ? painel : resumo }).strict(),
    z
      .object({
        ok: z.literal(false),
        erro: z.object({ codigo: z.string(), mensagem: z.string() }).strict(),
      })
      .strict(),
  ]);
  return schema.parse(valor);
}
