import type {
  ClienteWhatsappWeb,
  MensagemHumanaClienteWhatsapp,
} from './cliente-whatsapp-controlado';
import type { OrigemSaidasWhatsapp } from './origem-saidas-whatsapp';
import { limitarTempo } from './tempo-limite-whatsapp';

type ClienteNativo = Readonly<{
  on(evento: string, observador: (...argumentos: never[]) => void): void;
  getContactLidAndPhone?(
    ids: string[],
  ): Promise<readonly Readonly<{ lid?: string; pn?: string }>[]>;
}>;
type MensagemNativa = Readonly<{
  fromMe?: unknown;
  to?: unknown;
  timestamp?: unknown;
  id?: Readonly<{ id?: unknown; _serialized?: unknown }>;
}>;
export function criarObservacaoHumana(
  cliente: ClienteNativo,
  origem: OrigemSaidasWhatsapp,
  falhar: () => void,
): Pick<
  ClienteWhatsappWeb,
  'aoEnviarMensagemHumana' | 'aguardarIntervencoesHumanas' | 'notificarEnvioManual'
> {
  let observador: ((mensagem: MensagemHumanaClienteWhatsapp) => Promise<void>) | undefined;
  return {
    aoEnviarMensagemHumana: (receber) => {
      observador = receber;
      observarMensagensHumanas(cliente, origem, receber, falhar);
    },
    aguardarIntervencoesHumanas: () => origem.aguardar(),
    notificarEnvioManual: async (destinatario, correlacao) => {
      if (!observador) return;
      for (const destino of await resolverDestinatarios(cliente, destinatario))
        await observador({
          destinatario: destino,
          correlacao,
          emitidaEmSegundos: Math.floor(Date.now() / 1000),
        });
    },
  };
}
function observarMensagensHumanas(
  cliente: ClienteNativo,
  origem: OrigemSaidasWhatsapp,
  observador: (mensagem: MensagemHumanaClienteWhatsapp) => Promise<void>,
  falhar: () => void,
): void {
  cliente.on('message_create', (valor) => {
    const mensagem = valor as unknown as MensagemNativa;
    const entrada = validarMensagem(mensagem);
    if (!entrada) {
      if (
        mensagem.fromMe === true &&
        typeof mensagem.to === 'string' &&
        /@(?:c\.us|lid)$/.test(mensagem.to)
      )
        falhar();
      return;
    }
    void origem
      .observar(entrada.id, async () => {
        const destinos = await resolverDestinatarios(cliente, entrada.destinatario);
        if (!origem.estaAtiva()) return;
        for (const destinatario of destinos) await observador({ ...entrada, destinatario });
      })
      .catch(falhar);
  });
}
function validarMensagem(mensagem: MensagemNativa) {
  if (
    mensagem.fromMe !== true ||
    typeof mensagem.to !== 'string' ||
    !/^(?:\d{8,15}@c\.us|\d{1,20}@lid)$/.test(mensagem.to) ||
    typeof mensagem.id?.id !== 'string' ||
    !mensagem.id.id.trim() ||
    typeof mensagem.id._serialized !== 'string' ||
    !mensagem.id._serialized.trim() ||
    mensagem.id._serialized.length > 160 ||
    !instanteValido(mensagem.timestamp)
  )
    return undefined;
  return {
    id: mensagem.id.id,
    destinatario: mensagem.to,
    correlacao: mensagem.id._serialized,
    emitidaEmSegundos: mensagem.timestamp,
  };
}
function instanteValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}
async function resolverDestinatarios(
  cliente: ClienteNativo,
  destinatario: string,
): Promise<string[]> {
  const pares = await limitarTempo(
    cliente.getContactLidAndPhone?.([destinatario]) ?? Promise.resolve([]),
    2000,
  );
  const par = pares.length === 1 ? pares[0] : undefined;
  if (
    !par?.pn ||
    !par.lid ||
    !/^\d{8,15}@c\.us$/.test(par.pn) ||
    !/^\d{1,20}@lid$/.test(par.lid) ||
    ![par.pn, par.lid].includes(destinatario)
  )
    throw new Error('Não foi possível verificar o destinatário da intervenção humana.');
  return [par.pn, par.lid];
}
