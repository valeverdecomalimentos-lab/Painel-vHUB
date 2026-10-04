/**
 * Camada: infrastructure. Entrypoint público (§56).
 * Vazio por design — Fase 1 Discovery (§101).
 */
export {};
export { diagnosticarFirebird } from './consumer';
export { consultarBackupDrivePublico, FalhaDrivePublico } from './consumer';
export { CofreCredenciaisIa, FalhaCofreCredenciaisIa } from './configuracao';
export { PersistenciaAtendimentoSqlite } from './persistencia';
export type { ConfiguracaoInicialAtendimentoSqlite } from './persistencia';
