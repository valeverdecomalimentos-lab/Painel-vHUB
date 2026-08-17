import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Combina classes do Tailwind resolvendo conflitos (a última vence).
 *
 * O shadcn/ui gera este helper como `lib/utils.ts` por padrão. Aqui ele se
 * chama `cn.ts` porque o §52 proíbe arquivo chamado `utils` — e a regra
 * `no-generic-utils-files` do dependency-cruiser reprovaria o build.
 * O alias está apontado para cá em `components.json`.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
