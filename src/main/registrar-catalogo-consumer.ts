import { dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import {
  CONSUMER_CATALOGO_ESTADO,
  CONSUMER_CATALOGO_IMPORTAR,
} from '@contracts/catalogo-exportado-consumer';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { CatalogoExportadoConsumerLocal } from '@infrastructure/consumer/catalogo-exportado-consumer-local';
import type { ContextoConsumer } from './contexto-consumer';

export function registrarCatalogoConsumer(
  diretorioUsuario: string,
  contexto: ContextoConsumer,
  executar: <T>(operacao: () => Promise<T>) => Promise<ResultadoOperacao<T>>,
): void {
  const catalogo = new CatalogoExportadoConsumerLocal(join(diretorioUsuario, 'catalogos-consumer'));
  ipcMain.handle(CONSUMER_CATALOGO_ESTADO, () =>
    executar(async () => catalogo.estado(await contexto.lojaAtiva())),
  );
  ipcMain.handle(CONSUMER_CATALOGO_IMPORTAR, () =>
    executar(async () => {
      const lojaId = await contexto.lojaAtiva();
      const selecao = await dialog.showOpenDialog({
        title: 'Importar cardápio exportado do Consumer',
        properties: ['openFile'],
        filters: [{ name: 'Planilha Consumer', extensions: ['xlsx'] }],
      });
      const caminho = selecao.filePaths[0];
      if (selecao.canceled || !caminho) return null;
      contexto.validarAtivo();
      if (lojaId !== (await contexto.lojaAtiva())) throw new Error('A loja ativa mudou.');
      return catalogo.importar(lojaId, caminho);
    }),
  );
}
