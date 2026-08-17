import { contextBridge } from 'electron';

/**
 * Ponte mínima entre main e renderer (§58, §59).
 *
 * REGRA: nada é exposto aqui sem um contrato tipado em src/contracts/.
 * Proibido `ipcRenderer.invoke("anything", arbitraryObject)` (§59).
 *
 * O formato final de cada canal — nome, input schema, output schema,
 * autorização, timeout, erro, logging, teste — é definido na Fase 6,
 * depois que o Discovery mapear os 31 canais do legado.
 */

const api = {
  /** Versão do app. Único canal seguro o bastante para existir antes do Discovery. */
  version: process.env['npm_package_version'] ?? '0.0.0',
} as const;

export type PainelApi = typeof api;

contextBridge.exposeInMainWorld('painel', api);
