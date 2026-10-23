import { Notification } from 'electron';

export function notificarAtualizacaoConsumer(mensagem: string): void {
  if (Notification.isSupported())
    new Notification({ title: 'Atualização Consumer — vHUB', body: mensagem }).show();
}
