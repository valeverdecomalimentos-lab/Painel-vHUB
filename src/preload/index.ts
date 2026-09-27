import { contextBridge, ipcRenderer } from 'electron';
import { APPLICATION_INFO_CHANNEL, assertApplicationInfo, type PainelApi } from '@contracts/index';

const api: PainelApi = {
  applicationInfo: async () =>
    assertApplicationInfo(await ipcRenderer.invoke(APPLICATION_INFO_CHANNEL)),
};

contextBridge.exposeInMainWorld('painel', api);
