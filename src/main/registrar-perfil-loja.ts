import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { dialog, ipcMain } from 'electron';
import pino from 'pino';
import {
  PERFIL_LOJA_OBTER,
  PERFIL_LOJA_SALVAR,
  PERFIL_LOJA_IMPORTAR_LOGO,
  IMPRESSORAS_LISTAR,
  validarPerfilLoja,
  type ConfiguracaoPerfilLoja,
  type EstadoPerfilLoja,
  type PerfilLoja,
} from '@contracts/perfil-loja';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { RepositorioImagensLocais } from '@infrastructure/configuracao/repositorio-imagens-locais';
import {
  conferirImpressoraSalva,
  listarImpressorasDisponiveis,
  janelaPrincipalImpressao,
  FalhaImpressoraSalva,
} from './impressoras-disponiveis';

type Contexto = Readonly<{
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  diretorioUsuario: string;
}>;
const log = pino({ name: 'perfil-loja' });

export function registrarPerfilLoja(
  persistencia: ConfiguracaoPerfilLoja,
  contexto: Contexto,
): void {
  ipcMain.handle(IMPRESSORAS_LISTAR, (evento) =>
    executar(contexto, async () => {
      const lista = await listarImpressorasDisponiveis(
        janelaPrincipalImpressao(evento).webContents,
      );
      contexto.validarAtivo();
      return lista;
    }),
  );
  ipcMain.handle(PERFIL_LOJA_OBTER, () =>
    executar(contexto, async (loja) =>
      estadoPerfilLoja(persistencia, contexto.diretorioUsuario, loja),
    ),
  );
  ipcMain.handle(PERFIL_LOJA_SALVAR, (evento, valor: unknown) =>
    executar(contexto, async (loja) => {
      const perfil = validarPerfilLoja(valor);
      const anterior = await persistencia.obterPerfilLoja(loja);
      if (
        perfil.impressoraNome !== null &&
        (perfil.impressoraNome !== anterior.impressoraNome ||
          (perfil.impressaoAutomaticaPedidos && !anterior.impressaoAutomaticaPedidos))
      )
        await conferirImpressoraSalva(
          janelaPrincipalImpressao(evento).webContents,
          perfil.impressoraNome,
        );
      if (perfil.logo)
        await repositorioLogoLoja(contexto.diretorioUsuario, loja).obter(perfil.logo.arquivoId);
      contexto.validarAtivo();
      if (loja !== (await contexto.lojaAtiva())) throw new Error('A loja ativa mudou.');
      await persistencia.salvarPerfilLoja(loja, perfil);
      return estadoPerfilLoja(persistencia, contexto.diretorioUsuario, loja);
    }),
  );
  ipcMain.handle(PERFIL_LOJA_IMPORTAR_LOGO, () =>
    executar(contexto, async (loja) => {
      const selecao = await dialog.showOpenDialog({
        title: 'Escolher logo da loja',
        properties: ['openFile'],
        filters: [{ name: 'Logo (até 4 MB)', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
      });
      contexto.validarAtivo();
      const caminho = selecao.filePaths[0];
      return selecao.canceled || !caminho
        ? null
        : repositorioLogoLoja(contexto.diretorioUsuario, loja).importar(caminho);
    }),
  );
}
export function repositorioLogoLoja(
  diretorioUsuario: string,
  lojaId: string,
): RepositorioImagensLocais {
  const id = createHash('sha256').update(lojaId).digest('hex');
  return new RepositorioImagensLocais(join(diretorioUsuario, 'midias-loja', id), 4 * 1024 * 1024);
}
async function estadoPerfilLoja(
  persistencia: ConfiguracaoPerfilLoja,
  diretorioUsuario: string,
  loja: string,
): Promise<EstadoPerfilLoja> {
  const perfil: PerfilLoja = await persistencia.obterPerfilLoja(loja);
  let logoPreviewDataUrl: string | null = null;
  if (perfil.logo) {
    try {
      logoPreviewDataUrl = await repositorioLogoLoja(diretorioUsuario, loja).obter(
        perfil.logo.arquivoId,
      );
    } catch {
      log.warn({ codigo: 'LOGO_LOJA_INDISPONIVEL' }, 'Importe novamente a logo da loja.');
    }
  }
  return { perfil, logoPreviewDataUrl };
}
async function executar<T>(
  contexto: Contexto,
  operacao: (loja: string) => Promise<T>,
): Promise<ResultadoOperacao<T>> {
  try {
    contexto.validarAtivo();
    const loja = await contexto.lojaAtiva();
    contexto.validarAtivo();
    return { ok: true, valor: await operacao(loja) };
  } catch (erro) {
    log.warn({ codigo: 'PERFIL_LOJA_INDISPONIVEL' }, 'Operação do perfil da loja recusada.');
    return {
      ok: false,
      erro: {
        codigo: 'PERFIL_LOJA_INDISPONIVEL',
        mensagem:
          erro instanceof FalhaImpressoraSalva
            ? erro.message
            : 'Não foi possível concluir. Confira os campos e a imagem da loja.',
      },
    };
  }
}
