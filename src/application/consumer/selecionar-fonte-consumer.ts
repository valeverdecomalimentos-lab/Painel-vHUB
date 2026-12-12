import {
  validarManifestoFonteConsultaConsumer,
  validarRespostaFonteConsultaConsumer,
  validarSolicitacaoConsultaConsumer,
  type FonteConsultaConsumer,
  type MotivoIncompatibilidadeFonteConsumer,
  type RespostaFonteConsultaConsumer,
  type ResultadoConsultaConsumer,
  type SelecaoFonteConsumer,
  type SolicitacaoConsultaConsumer,
  type TentativaConsultaConsumer,
} from '@contracts/fonte-consulta-consumer';

type Dependencias = Readonly<{
  principal: FonteConsultaConsumer;
  contingencia?: FonteConsultaConsumer;
  agora: () => number;
  revalidarContexto: (consulta: SolicitacaoConsultaConsumer) => Promise<boolean>;
}>;

export function criarSeletorFonteConsumer(dependencias: Dependencias) {
  const principal = prepararFonte(dependencias.principal);
  const contingencia = dependencias.contingencia
    ? prepararFonte(dependencias.contingencia)
    : undefined;
  if (
    contingencia &&
    (principal.manifesto.lojaId !== contingencia.manifesto.lojaId ||
      principal.manifesto.origem.fonteId === contingencia.manifesto.origem.fonteId)
  )
    throw new Error('As fontes Consumer precisam ser distintas e pertencer à mesma loja.');
  return {
    async consultar<T>(
      entrada: SolicitacaoConsultaConsumer,
      validarDados: (valor: unknown) => T | Promise<T>,
    ): Promise<SelecaoFonteConsumer<T>> {
      const consulta = Object.freeze(validarSolicitacaoConsultaConsumer(entrada));
      const tentativas: TentativaConsultaConsumer[] = [];
      const primario = await consultarFonte(principal, consulta, validarDados, dependencias);
      tentativas.push(primario.tentativa);
      if (primario.resultado.estado !== 'indisponivel' || !contingencia)
        return { resultado: primario.resultado, tentativas, emContingencia: false };
      const alternativo = await consultarFonte(contingencia, consulta, validarDados, dependencias);
      tentativas.push(alternativo.tentativa);
      return { resultado: alternativo.resultado, tentativas, emContingencia: true };
    },
  };
}

function prepararFonte(fonte: FonteConsultaConsumer): FonteConsultaConsumer {
  const manifesto = validarManifestoFonteConsultaConsumer(fonte.manifesto);
  return {
    manifesto: Object.freeze({
      ...manifesto,
      origem: Object.freeze(manifesto.origem),
      finalidades: Object.freeze([...manifesto.finalidades]),
    }),
    consultar: fonte.consultar.bind(fonte),
  };
}

async function consultarFonte<T>(
  fonte: FonteConsultaConsumer,
  consulta: SolicitacaoConsultaConsumer,
  validarDados: (valor: unknown) => T | Promise<T>,
  dependencias: Dependencias,
) {
  const consultadaEmMs = instanteConsulta(dependencias.agora);
  const resultado = await executarConsulta(fonte, consulta, validarDados, {
    dependencias,
    inicio: consultadaEmMs,
  });
  const tentativa: TentativaConsultaConsumer = {
    fonteId: fonte.manifesto.origem.fonteId,
    origem: fonte.manifesto.origem.tipo,
    estado: resultado.estado,
    consultadaEmMs: consultadaEmMs ?? null,
    ...('dadosEmMs' in resultado ? { dadosEmMs: resultado.dadosEmMs } : {}),
  };
  return { resultado, tentativa };
}

async function executarConsulta<T>(
  fonte: FonteConsultaConsumer,
  consulta: SolicitacaoConsultaConsumer,
  validarDados: (valor: unknown) => T | Promise<T>,
  contexto: Readonly<{ dependencias: Dependencias; inicio: number | undefined }>,
): Promise<ResultadoConsultaConsumer<T>> {
  const { dependencias, inicio } = contexto;
  const falhar = (motivo: MotivoIncompatibilidadeFonteConsumer) =>
    incompatibilidade(fonte, consulta, motivo);
  if (inicio === undefined) return falhar('data_invalida');
  if (
    fonte.manifesto.lojaId !== consulta.lojaId ||
    !fonte.manifesto.finalidades.includes(consulta.finalidade)
  )
    return falhar('finalidade_nao_autorizada');
  if (!(await contextoEstaVigente(dependencias, consulta))) return falhar('contexto_alterado');
  let resposta: RespostaFonteConsultaConsumer;
  try {
    const recebida = await fonte.consultar(consulta);
    try {
      resposta = validarRespostaFonteConsultaConsumer(recebida);
    } catch {
      return falhar('resposta_invalida');
    }
  } catch {
    return falhar('falha_nao_classificada');
  }
  const divergencia = conferirContextoResposta(fonte, consulta, resposta);
  if (divergencia) return falhar(divergencia);
  const espera = { dependencias, inicio };
  const falhaVigencia = await conferirRespostaVigente(fonte, resposta, espera);
  if (falhaVigencia) return falhaVigencia;
  if (resposta.estado !== 'encontrado') return resposta;
  const validada = await validarDadosEncontrados(resposta, validarDados);
  return (await conferirRespostaVigente(fonte, validada, espera)) ?? validada;
}

async function conferirRespostaVigente<T>(
  fonte: FonteConsultaConsumer,
  resposta: ResultadoConsultaConsumer<T>,
  espera: Readonly<{ dependencias: Dependencias; inicio: number }>,
): Promise<Exclude<RespostaFonteConsultaConsumer, { estado: 'encontrado' }> | undefined> {
  if (!(await contextoEstaVigente(espera.dependencias, resposta.consulta)))
    return incompatibilidade(fonte, resposta.consulta, 'contexto_alterado');
  return conferirPrazoResposta(
    fonte,
    resposta,
    instanteConsulta(espera.dependencias.agora),
    espera.inicio,
  );
}

function conferirPrazoResposta(
  fonte: FonteConsultaConsumer,
  resposta: ResultadoConsultaConsumer<unknown>,
  agora: number | undefined,
  inicio: number,
): Exclude<RespostaFonteConsultaConsumer, { estado: 'encontrado' }> | undefined {
  if (agora === undefined || agora < inicio)
    return incompatibilidade(fonte, resposta.consulta, 'data_invalida');
  if (!('dadosEmMs' in resposta)) return undefined;
  if (resposta.dadosEmMs > agora)
    return incompatibilidade(fonte, resposta.consulta, 'data_invalida');
  if (agora - resposta.dadosEmMs <= fonte.manifesto.validadeMaximaMs) return undefined;
  return {
    consulta: resposta.consulta,
    origem: fonte.manifesto.origem,
    estado: 'vencido',
    dadosEmMs: resposta.dadosEmMs,
  };
}

function conferirContextoResposta(
  fonte: FonteConsultaConsumer,
  consulta: SolicitacaoConsultaConsumer,
  resposta: RespostaFonteConsultaConsumer,
): MotivoIncompatibilidadeFonteConsumer | undefined {
  const origem = fonte.manifesto.origem;
  if (resposta.origem.fonteId !== origem.fonteId || resposta.origem.tipo !== origem.tipo)
    return 'origem_divergente';
  if (resposta.origem.versaoSchema !== origem.versaoSchema) return 'schema_incompativel';
  const contexto = resposta.consulta;
  if (
    contexto.lojaId !== consulta.lojaId ||
    contexto.finalidade !== consulta.finalidade ||
    contexto.chave !== consulta.chave ||
    contexto.revisaoIdentidade !== consulta.revisaoIdentidade
  )
    return 'contexto_alterado';
  return undefined;
}

async function validarDadosEncontrados<T>(
  resposta: Extract<RespostaFonteConsultaConsumer, { estado: 'encontrado' }>,
  validarDados: (valor: unknown) => T | Promise<T>,
): Promise<ResultadoConsultaConsumer<T>> {
  try {
    const dados = await validarDados(structuredClone(resposta.dados));
    if (dados === null || dados === undefined) throw new Error('Dado ausente.');
    return { ...resposta, dados };
  } catch {
    return {
      consulta: resposta.consulta,
      origem: resposta.origem,
      estado: 'incompativel',
      motivo: 'dados_invalidos',
    };
  }
}

function incompatibilidade(
  fonte: FonteConsultaConsumer,
  consulta: SolicitacaoConsultaConsumer,
  motivo: MotivoIncompatibilidadeFonteConsumer,
): Extract<RespostaFonteConsultaConsumer, { estado: 'incompativel' }> {
  return { consulta, origem: fonte.manifesto.origem, estado: 'incompativel', motivo };
}

async function contextoEstaVigente(
  dependencias: Dependencias,
  consulta: SolicitacaoConsultaConsumer,
) {
  try {
    const vigente: unknown = await dependencias.revalidarContexto(consulta);
    return vigente === true;
  } catch {
    return false;
  }
}

function instanteConsulta(agora: () => number): number | undefined {
  try {
    const instante = agora();
    return Number.isSafeInteger(instante) && instante > 0 ? instante : undefined;
  } catch {
    return undefined;
  }
}
