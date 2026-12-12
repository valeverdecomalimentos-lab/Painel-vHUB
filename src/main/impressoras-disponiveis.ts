import { BrowserWindow, type IpcMainInvokeEvent, type WebContents } from 'electron';
import {
  validarListaImpressoras,
  validarNomeImpressora,
  type ConfiguracaoPerfilLoja,
  type PerfilLoja,
} from '@contracts/perfil-loja';

export async function conferirContextoImpressao(
  persistencia: ConfiguracaoPerfilLoja,
  contexto: Readonly<{ lojaAtiva: () => Promise<string>; validarAtivo: () => void }>,
  loja: string,
  perfil: PerfilLoja,
): Promise<void> {
  if (JSON.stringify(await persistencia.obterPerfilLoja(loja)) !== JSON.stringify(perfil))
    throw new Error('O perfil ou a impressora foi alterado. Atualize antes de imprimir.');
  if (loja !== (await contexto.lojaAtiva())) throw new Error('A loja ativa mudou.');
  contexto.validarAtivo();
}

export class FalhaImpressoraSalva extends Error {
  constructor() {
    super(
      'Não foi possível localizar a impressora salva. Abra Configurações → Perfil da loja para atualizar ou trocar. Nenhuma outra impressora foi escolhida.',
    );
  }
}
export function janelaPrincipalImpressao(evento: IpcMainInvokeEvent): BrowserWindow {
  const pai = BrowserWindow.fromWebContents(evento.sender);
  if (
    !pai ||
    !(pai instanceof BrowserWindow) ||
    pai.isDestroyed() ||
    evento.senderFrame !== evento.sender.mainFrame
  )
    throw new Error('Janela indisponível.');
  return pai;
}
export async function listarImpressorasDisponiveis(
  conteudo: Pick<WebContents, 'getPrintersAsync'>,
) {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    const impressoras = await Promise.race([
      conteudo.getPrintersAsync(),
      new Promise<never>((_resolve, reject) => {
        temporizador = setTimeout(() => {
          reject(new Error('Consulta de impressoras excedeu o limite.'));
        }, 5000);
      }),
    ]);
    if (!Array.isArray(impressoras) || impressoras.length > 200) throw new Error('Lista inválida.');
    return validarListaImpressoras(
      impressoras.map((p) => ({ nome: p.name, nomeExibido: p.displayName || p.name })),
    );
  } finally {
    clearTimeout(temporizador);
  }
}
export async function conferirImpressoraSalva(
  conteudo: Pick<WebContents, 'getPrintersAsync'>,
  nome: string,
) {
  try {
    validarNomeImpressora(nome);
    if (!(await listarImpressorasDisponiveis(conteudo)).some((p) => p.nome === nome))
      throw new Error('Ausente.');
  } catch {
    throw new FalhaImpressoraSalva();
  }
}
