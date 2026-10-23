import { describe, expect, it, vi } from 'vitest';
import { OrigemSaidasWhatsapp } from './origem-saidas-whatsapp';

function pendente<T>() {
  let resolver!: (valor: T) => void;
  const promessa = new Promise<T>((resolve) => {
    resolver = resolve;
  });
  return { promessa, resolver };
}
describe('origem das mensagens próprias', () => {
  it('intervenção durante a verificação final é persistida antes de reconferir e não inicia SDK', async () => {
    const origem = new OrigemSaidasWhatsapp();
    const verificarPendente = pendente<undefined>();
    const registrar = vi.fn(() => Promise.resolve());
    const verificar = vi
      .fn()
      .mockImplementationOnce(() => verificarPendente.promessa)
      .mockRejectedValueOnce(new Error('pausa ativa'));
    const sdk = vi.fn(() => Promise.resolve('bot'));
    const envio = origem.enviar(sdk, verificar);
    const rejeicao = expect(envio).rejects.toThrow('pausa ativa');
    await vi.waitFor(() => {
      expect(verificar).toHaveBeenCalledOnce();
    });
    await origem.observar('humano', registrar);
    expect(registrar).toHaveBeenCalledOnce();
    verificarPendente.resolver(undefined);
    await rejeicao;
    expect(verificar).toHaveBeenCalledTimes(2);
    expect(sdk).not.toHaveBeenCalled();
  });
  it('exclui echo antes e depois do resultado sem comparar conteúdo', async () => {
    const origem = new OrigemSaidasWhatsapp();
    const enviar = pendente<string>();
    const publicar = vi.fn(() => Promise.resolve());
    const sdk = vi.fn(() => enviar.promessa);
    const envio = origem.enviar(sdk);
    await vi.waitFor(() => {
      expect(sdk).toHaveBeenCalledOnce();
    });
    await origem.observar('bot', publicar);
    enviar.resolver('bot');
    await envio;
    await origem.observar('bot', publicar);
    expect(publicar).not.toHaveBeenCalled();
  });
  it('aguarda registro da intervenção intercalada antes de liberar o envio', async () => {
    const origem = new OrigemSaidasWhatsapp();
    const enviar = pendente<string>();
    const registrar = pendente<undefined>();
    const publicar = vi.fn(() => registrar.promessa);
    let concluido = false;
    const sdk = vi.fn(() => enviar.promessa);
    const envio = origem.enviar(sdk).then(() => {
      concluido = true;
    });
    await vi.waitFor(() => {
      expect(sdk).toHaveBeenCalledOnce();
    });
    await origem.observar('humano', publicar);
    await origem.observar(
      'bot',
      vi.fn(() => Promise.resolve()),
    );
    enviar.resolver('bot');
    await vi.waitFor(() => {
      expect(publicar).toHaveBeenCalledOnce();
    });
    expect(concluido).toBe(false);
    registrar.resolver(undefined);
    await envio;
    expect(concluido).toBe(true);
  });
  it('não inicia SDK antes de confirmar a publicação humana pendente', async () => {
    const origem = new OrigemSaidasWhatsapp();
    const registrar = pendente<undefined>();
    const registro = origem.observar('humano', () => registrar.promessa);
    const sdk = vi.fn(() => Promise.resolve('bot'));
    const envio = origem.enviar(sdk);
    expect(sdk).not.toHaveBeenCalled();
    registrar.resolver(undefined);
    await registro;
    await envio;
    expect(sdk).toHaveBeenCalledOnce();
  });
  it('falha de registro bloqueia novos envios sem retry silencioso', async () => {
    const origem = new OrigemSaidasWhatsapp();
    await expect(
      origem.observar('humano', () => Promise.reject(new Error('falha sintética'))),
    ).rejects.toThrow('falha sintética');
    const sdk = vi.fn(() => Promise.resolve('bot'));
    await expect(origem.enviar(sdk)).rejects.toThrow('falha sintética');
    expect(sdk).not.toHaveBeenCalled();
  });
  it('encerramento descarta callbacks retidos da sessão antiga', async () => {
    const origem = new OrigemSaidasWhatsapp();
    const enviar = pendente<string>();
    const publicar = vi.fn(() => Promise.resolve());
    const sdk = vi.fn(() => enviar.promessa);
    const envio = origem.enviar(sdk);
    await vi.waitFor(() => {
      expect(sdk).toHaveBeenCalledOnce();
    });
    await origem.observar('humano', publicar);
    origem.encerrar();
    enviar.resolver('bot');
    await envio;
    expect(publicar).not.toHaveBeenCalled();
  });
});
