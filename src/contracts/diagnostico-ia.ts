const mensagens = {
  MODELO_INVALIDO: 'Escolha um modelo válido; não coloque a chave de API no campo Modelo.',
  CHAVE_AUSENTE: 'Cadastre a chave do provedor no cofre acima e tente novamente.',
  COFRE_INDISPONIVEL: 'Não foi possível abrir a chave protegida neste perfil do Windows.',
  AUTENTICACAO_RECUSADA:
    'O Google/provedor recusou a chave ou sua permissão. Confira a chave e o projeto da conta.',
  MODELO_NAO_ENCONTRADO: 'Modelo não encontrado. Atualize a lista, escolha outro modelo e salve.',
  COTA_EXCEDIDA:
    'Cota ou limite de requisições da conta atingido. Confira os limites/créditos no provedor.',
  REQUISICAO_RECUSADA:
    'A requisição foi recusada. Confira a chave e escolha um modelo de texto com saída estruturada.',
  SERVICO_INDISPONIVEL:
    'O serviço de IA está indisponível. O fluxo por etapas continua funcionando.',
  TEMPO_EXCEDIDO:
    'A IA excedeu o tempo configurado. Confira a conexão ou ajuste o limite de tempo.',
  RESPOSTA_INVALIDA:
    'A IA não devolveu escolhas válidas. Teste outro modelo compatível com saída estruturada.',
  SAIDA_INCOMPLETA:
    'A IA atingiu o limite de saída. Ajuste os tokens ou escolha um modelo Flash/Flash-Lite.',
  RESPOSTA_BLOQUEADA: 'O provedor bloqueou a resposta. O pedido não foi confirmado pela IA.',
  CONTEXTO_EXCEDIDO:
    'O contexto excede o limite configurado. Reduza o contexto ou ajuste o limite.',
  LIMITE_LOCAL: 'Limite local de testes/chamadas atingido. Confira os tetos configurados.',
  CATALOGO_INVALIDO:
    'O catálogo recebido é inválido ou excede os limites. Nenhuma opção foi aplicada.',
  REDE_INDISPONIVEL:
    'Não foi possível alcançar a IA. Confira a conexão e, para IA local, o servidor iniciado.',
} as const;
export type CodigoFalhaIa = keyof typeof mensagens;
export type DiagnosticoIa = Readonly<{ codigo: CodigoFalhaIa; mensagem: string }>;
export type ResultadoTesteIa = Readonly<{ disponivel: boolean; diagnostico?: DiagnosticoIa }>;

export function diagnosticoIa(codigo: CodigoFalhaIa): DiagnosticoIa {
  return { codigo, mensagem: mensagens[codigo] };
}
export function validarDiagnosticoIa(valor: unknown): DiagnosticoIa {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Diagnóstico IA inválido.');
  const r = valor as Record<string, unknown>;
  const codigo = r['codigo'];
  if (
    Object.keys(r).length !== 2 ||
    typeof codigo !== 'string' ||
    !Object.hasOwn(mensagens, codigo)
  )
    throw new Error('Diagnóstico IA inválido.');
  const d = diagnosticoIa(codigo as CodigoFalhaIa);
  if (r['mensagem'] !== d.mensagem) throw new Error('Diagnóstico IA inválido.');
  return d;
}
