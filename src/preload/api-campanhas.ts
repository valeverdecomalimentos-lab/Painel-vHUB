import { ipcRenderer } from 'electron';
import {
  CAMPANHAS_CONSULTAR,
  CAMPANHA_PREPARAR,
  CAMPANHA_TESTAR,
  CAMPANHA_COMANDAR,
  validarPreparacaoCampanha,
  validarReferenciaCampanha,
  validarComandoCampanha,
  validarResultadoCampanha,
  type ApiCampanhas,
} from '@contracts/campanhas';
import { invocarIpcComLimite } from './invocar-ipc-com-limite';

export const apiCampanhas: ApiCampanhas = {
  consultar: async () =>
    validarResultadoCampanha(await ipcRenderer.invoke(CAMPANHAS_CONSULTAR), 'painel'),
  preparar: async (entrada) =>
    validarResultadoCampanha(
      await ipcRenderer.invoke(CAMPANHA_PREPARAR, validarPreparacaoCampanha(entrada)),
      'resumo',
    ),
  testar: async (entrada) =>
    validarResultadoCampanha(
      await invocarIpcComLimite(
        ipcRenderer.invoke(CAMPANHA_TESTAR, validarReferenciaCampanha(entrada)),
        'O resultado do teste ainda não foi confirmado. Atualize antes de tentar novamente.',
        45_000,
      ),
      'resumo',
    ),
  comandar: async (entrada) =>
    validarResultadoCampanha(
      await ipcRenderer.invoke(CAMPANHA_COMANDAR, validarComandoCampanha(entrada)),
      'resumo',
    ),
};
