import { diagnosticoIa, type CodigoFalhaIa, type DiagnosticoIa } from '@contracts/diagnostico-ia';

export class FalhaConsultaIa extends Error {
  constructor(readonly codigo: CodigoFalhaIa) {
    super(diagnosticoIa(codigo).mensagem);
    this.name = 'FalhaConsultaIa';
  }
}
export function classificarFalhaIa(erro: unknown): DiagnosticoIa {
  return diagnosticoIa(erro instanceof FalhaConsultaIa ? erro.codigo : 'REDE_INDISPONIVEL');
}
export function falhaHttpIa(status: number): FalhaConsultaIa {
  if ([401, 403].includes(status)) return new FalhaConsultaIa('AUTENTICACAO_RECUSADA');
  if (status === 404) return new FalhaConsultaIa('MODELO_NAO_ENCONTRADO');
  if ([402, 429].includes(status)) return new FalhaConsultaIa('COTA_EXCEDIDA');
  return new FalhaConsultaIa(status >= 500 ? 'SERVICO_INDISPONIVEL' : 'REQUISICAO_RECUSADA');
}
