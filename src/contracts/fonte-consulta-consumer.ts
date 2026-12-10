import { z } from 'zod';

const identificador = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9:._-]*$/u);
const instante = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const finalidade = z.enum(['endereco_cadastrado', 'catalogo_produtos']);

const solicitacaoConsultaConsumerSchema = z.strictObject({
  lojaId: identificador,
  finalidade,
  chave: identificador,
  revisaoIdentidade: identificador,
});

const origemConsultaConsumerSchema = z.strictObject({
  fonteId: identificador,
  tipo: z.enum(['snapshot', 'replica_autorizada', 'firebird_autorizado']),
  versaoSchema: identificador,
});

const manifestoFonteConsultaConsumerSchema = z.strictObject({
  lojaId: identificador,
  origem: origemConsultaConsumerSchema,
  finalidades: z.array(finalidade).min(1).max(2),
  validadeMaximaMs: instante,
});

const motivoIncompatibilidade = z.enum([
  'schema_incompativel',
  'identidade_ambigua',
  'contexto_alterado',
  'origem_divergente',
  'resposta_invalida',
  'dados_invalidos',
  'data_invalida',
  'falha_nao_classificada',
  'finalidade_nao_autorizada',
]);

const contextoResposta = {
  consulta: solicitacaoConsultaConsumerSchema,
  origem: origemConsultaConsumerSchema,
};

const respostaFonteConsultaConsumerSchema = z.discriminatedUnion('estado', [
  z.strictObject({
    ...contextoResposta,
    estado: z.literal('encontrado'),
    identidade: z.literal('unica'),
    dadosEmMs: instante,
    dados: z.unknown(),
  }),
  z.strictObject({
    ...contextoResposta,
    estado: z.literal('ausente'),
    motivo: z.enum(['nao_encontrado', 'excluido']),
    dadosEmMs: instante,
  }),
  z.strictObject({
    ...contextoResposta,
    estado: z.literal('indisponivel'),
    motivo: z.enum(['sem_conexao', 'nao_configurada', 'temporariamente_indisponivel']),
  }),
  z.strictObject({
    ...contextoResposta,
    estado: z.literal('vencido'),
    dadosEmMs: instante,
  }),
  z.strictObject({
    ...contextoResposta,
    estado: z.literal('incompativel'),
    motivo: motivoIncompatibilidade,
  }),
]);

export type SolicitacaoConsultaConsumer = Readonly<
  z.infer<typeof solicitacaoConsultaConsumerSchema>
>;
export type OrigemConsultaConsumer = Readonly<z.infer<typeof origemConsultaConsumerSchema>>;
export type ManifestoFonteConsultaConsumer = Readonly<
  Omit<z.infer<typeof manifestoFonteConsultaConsumerSchema>, 'finalidades'> & {
    finalidades: readonly SolicitacaoConsultaConsumer['finalidade'][];
  }
>;
export type RespostaFonteConsultaConsumer = Readonly<
  z.infer<typeof respostaFonteConsultaConsumerSchema>
>;
export type MotivoIncompatibilidadeFonteConsumer = z.infer<typeof motivoIncompatibilidade>;
export type ResultadoConsultaConsumer<T> =
  | Exclude<RespostaFonteConsultaConsumer, { estado: 'encontrado' }>
  | Readonly<
      Omit<Extract<RespostaFonteConsultaConsumer, { estado: 'encontrado' }>, 'dados'> & {
        dados: T;
      }
    >;

export interface FonteConsultaConsumer {
  readonly manifesto: ManifestoFonteConsultaConsumer;
  consultar(solicitacao: SolicitacaoConsultaConsumer): Promise<unknown>;
}

export type TentativaConsultaConsumer = Readonly<{
  fonteId: string;
  origem: OrigemConsultaConsumer['tipo'];
  estado: RespostaFonteConsultaConsumer['estado'];
  consultadaEmMs: number | null;
  dadosEmMs?: number;
}>;

export type SelecaoFonteConsumer<T> = Readonly<{
  resultado: ResultadoConsultaConsumer<T>;
  tentativas: readonly TentativaConsultaConsumer[];
  emContingencia: boolean;
}>;

export function validarSolicitacaoConsultaConsumer(valor: unknown): SolicitacaoConsultaConsumer {
  try {
    return solicitacaoConsultaConsumerSchema.parse(valor);
  } catch {
    throw new Error('Consulta Consumer inválida.');
  }
}

export function validarManifestoFonteConsultaConsumer(
  valor: unknown,
): ManifestoFonteConsultaConsumer {
  try {
    const manifesto = manifestoFonteConsultaConsumerSchema.parse(valor);
    if (new Set(manifesto.finalidades).size !== manifesto.finalidades.length)
      throw new Error('Finalidade duplicada.');
    return manifesto;
  } catch {
    throw new Error('Fonte de consulta Consumer inválida.');
  }
}

export function validarRespostaFonteConsultaConsumer(
  valor: unknown,
): RespostaFonteConsultaConsumer {
  try {
    return respostaFonteConsultaConsumerSchema.parse(valor);
  } catch {
    throw new Error('Resposta da fonte Consumer inválida.');
  }
}
