import type { PainelApi } from '@contracts/index';

declare global {
  interface Window {
    painel: PainelApi;
  }
}

export {};
