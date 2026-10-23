import {
  validarIdentidadeContato,
  type IdentidadeContatoAtendimento,
} from '@contracts/identidade-contato-atendimento';
import pino from 'pino';
const log = pino({ name: 'identificacao-atendimento' });
type PersistenciaTelefones = Readonly<{
  obterTelefoneContato(loja: string, contato: string): Promise<string | null>;
  registrarTelefoneContato(loja: string, contato: string, telefone: string): Promise<void>;
}>;
type SessaoWhatsapp = Readonly<{
  lojaId: string | null;
  adapter: Readonly<{
    obterTelefoneVerificado(contato: string): Promise<string | null>;
    obterIdentificadorSessao(): string;
  }> | null;
}>;
export class IdentificarContatosAtendimento {
  constructor(
    private readonly persistencia: PersistenciaTelefones,
    private readonly nomes: (
      loja: string,
      telefones: readonly string[],
    ) => Promise<ReadonlyMap<string, string>>,
    private readonly sessao: () => SessaoWhatsapp,
  ) {}
  async consultar(
    loja: string,
    contatos: readonly string[],
  ): Promise<readonly IdentidadeContatoAtendimento[]> {
    const telefones = await Promise.all(
      contatos.map((contato) => this.persistencia.obterTelefoneContato(loja, contato)),
    );
    let nomes: ReadonlyMap<string, string> = new Map();
    try {
      nomes = await this.nomes(
        loja,
        telefones.filter((t): t is string => t !== null),
      );
    } catch {
      log.warn(
        { codigo: 'NOMES_CONTATOS_INDISPONIVEIS' },
        'Nomes indisponíveis; preservar telefone verificado.',
      );
    }
    return telefones.map((telefone) => {
      try {
        return validarIdentidadeContato({
          telefone,
          nome: telefone ? (nomes.get(telefone) ?? null) : null,
        });
      } catch {
        log.warn({ codigo: 'NOME_CONTATO_INVALIDO' }, 'Nome inválido omitido.');
        return { telefone, nome: null };
      }
    });
  }
  async registrarEntrada(loja: string, contato: string): Promise<void> {
    const atual = this.sessao();
    if (!atual.adapter || atual.lojaId !== loja) return;
    const sessaoId = atual.adapter.obterIdentificadorSessao();
    const telefone = await telefoneComPrazo(atual.adapter, contato);
    const nova = this.sessao();
    if (
      telefone &&
      /^\d{8,15}$/.test(telefone) &&
      nova.adapter === atual.adapter &&
      nova.lojaId === loja &&
      nova.adapter.obterIdentificadorSessao() === sessaoId
    )
      await this.persistencia.registrarTelefoneContato(loja, contato, telefone);
  }
}
async function telefoneComPrazo(adapter: NonNullable<SessaoWhatsapp['adapter']>, contato: string) {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      adapter.obterTelefoneVerificado(contato),
      new Promise<null>((resolve) => {
        temporizador = setTimeout(() => {
          resolve(null);
        }, 1500);
      }),
    ]);
  } finally {
    clearTimeout(temporizador);
  }
}
