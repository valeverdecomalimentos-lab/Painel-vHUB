import type { PainelApi } from '@contracts/painel-api';

declare global {
  interface Window {
    painel: PainelApi;
  }
}

export {};
