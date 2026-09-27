/**
 * Kernel compartilhado (§52).
 *
 * Vazio por design: a Fase 1 (Discovery) proíbe código de domínio (§101).
 * A taxonomia de erros do §40 e o Result type entram na Fase 6 (Fundação),
 * depois que o Discovery disser quais erros o sistema realmente produz.
 */
export { applicationError } from './application-error';
export type { ApplicationError, ApplicationErrorCode } from './application-error';
export { err, ok } from './result';
export type { Result } from './result';
