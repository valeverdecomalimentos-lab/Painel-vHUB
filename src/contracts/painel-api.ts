import type { ApplicationInfo } from './application-info';

export type PainelApi = Readonly<{
  applicationInfo: () => Promise<ApplicationInfo>;
}>;
