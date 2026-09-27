export type ApplicationErrorCode =
  'VALIDATION' | 'NOT_FOUND' | 'CONFLICT' | 'UNAUTHORIZED' | 'UNAVAILABLE' | 'INTERNAL';

export type ApplicationError = Readonly<{
  code: ApplicationErrorCode;
  message: string;
  retryable: boolean;
}>;

export function applicationError(
  code: ApplicationErrorCode,
  message: string,
  retryable = false,
): ApplicationError {
  return { code, message, retryable };
}
