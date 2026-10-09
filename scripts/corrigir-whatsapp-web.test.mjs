import { describe, expect, it, vi } from 'vitest';
import { corrigirFonteWhatsappWeb, corrigirInjecaoWhatsappWeb } from './corrigir-whatsapp-web.mjs';

const FONTE_VULNERAVEL = `        let start = Date.now();
        let timeout = this.options.authTimeoutMs;
        let res = false;
        while (start > Date.now() - timeout) {
            res = await this.pupPage.evaluate(
                'window.Debug?.VERSION != undefined',
            );
            if (res) {
                break;
            }
            await new Promise((r) => setTimeout(r, 200));
        }
        if (!res) {
            throw 'auth timeout';
        }
                    let start = Date.now();
                    let res = false;
                    while (start > Date.now() - 30000) {
                        // Check window.WWebJS Injection
                        res = await this.pupPage.evaluate(
                            'window.WWebJS != undefined',
                        );
                        if (res) {
                            break;
                        }
                        await new Promise((r) => setTimeout(r, 200));
                    }
                    if (!res) {
                        throw 'ready timeout';
                    }
        await this.inject();

        this.pupPage.on('framenavigated', async (frame) => {
            if (frame.url().includes('post_logout=1') || this.lastLoggedOut) {
                this.emit(Events.DISCONNECTED, 'LOGOUT');
                await this.authStrategy.logout();
                await this.authStrategy.beforeBrowserInitialized();
                await this.authStrategy.afterBrowserInitialized();
                this.lastLoggedOut = false;
            }
            await this.inject();
        });`;

describe('correcao local do whatsapp-web.js', () => {
  it('aplica os tres pontos da correcao e permanece idempotente', () => {
    const corrigida = corrigirFonteWhatsappWeb(FONTE_VULNERAVEL);

    expect(corrigida).toContain("waitForFunction(\n            'window.Debug?.VERSION");
    expect(corrigida).toContain("waitForFunction(\n                        'window.WWebJS");
    expect(corrigida.indexOf("this.pupPage.on('framenavigated'")).toBeLessThan(
      corrigida.lastIndexOf('await this.inject();'),
    );
    expect(corrigirFonteWhatsappWeb(corrigida)).toBe(corrigida);
  });

  it('rejeita uma fonte desconhecida', () => {
    expect(() => corrigirFonteWhatsappWeb('class Client {}')).toThrow(
      'Fonte inesperada em espera do Debug.VERSION.',
    );
  });
});

describe('compatibilidade das chaves de mensagem', () => {
  const injecao = `const getMessageModel = (message) => {
        const msg = message.serialize();
        return msg;
  };
  const enviada = (newMsgKey) => colecao.Msg.get(newMsgKey._serialized);`;

  it('preserva a chave legada e recupera a chave atual pelo método público', () => {
    const codigo = corrigirInjecaoWhatsappWeb(injecao);
    const consultar = vi.fn();
    const funcoes = runInNewContext(`${codigo}; ({ getMessageModel, enviada });`, {
      colecao: { Msg: { get: consultar } },
    });
    for (const fimLinha of ['\n', '\r\n']) {
      const fonte = injecao.replaceAll('\n', fimLinha);
      const corrigida = corrigirInjecaoWhatsappWeb(fonte);
      expect(corrigirInjecaoWhatsappWeb(corrigida)).toBe(corrigida);
    }
    const serializar = (id) => ({ id, serialize: () => ({ id, body: 'oi' }) });
    expect(funcoes.getMessageModel(serializar({ _serialized: 'legada' })).id._serialized).toBe(
      'legada',
    );
    const atual = { id: 'evento', $1: 'chave-atual', toString: () => 'chave-atual' };
    expect(funcoes.getMessageModel(serializar(atual)).id._serialized).toBe('chave-atual');
    funcoes.enviada(atual);
    expect(consultar).toHaveBeenCalledExactlyOnceWith('chave-atual');
    expect(atual).not.toHaveProperty('_serialized');
  });

  it('interrompe a instalação quando a injeção muda fora do formato homologado', () => {
    expect(() => corrigirInjecaoWhatsappWeb('const msg = outroFormato();')).toThrow(
      'Fonte inesperada em serializacao da chave da mensagem.',
    );
    expect(() =>
      corrigirInjecaoWhatsappWeb(injecao.replace('newMsgKey._serialized', 'outra')),
    ).toThrow('Fonte inesperada em consulta da mensagem enviada pela chave canonica.');
  });

  it('rejeita fontes mistas e duplicadas mesmo quando um trecho já está corrigido', () => {
    const corrigida = corrigirInjecaoWhatsappWeb(injecao);
    for (const trecho of [
      '.Msg.get(newMsgKey._serialized);',
      '.Msg.get(newMsgKey.toString());',
      '        const msg = message.serialize();',
    ]) {
      expect(() => corrigirInjecaoWhatsappWeb(`${corrigida}\n${trecho}`)).toThrow(
        'Fonte inesperada',
      );
    }
    expect(() => corrigirInjecaoWhatsappWeb(`${injecao}\n${injecao}`)).toThrow('Fonte inesperada');
    expect(() =>
      corrigirInjecaoWhatsappWeb(
        `${corrigida}\n.Msg.get(newMsgKey.toString());\n.Msg.get(newMsgKey._serialized);`,
      ),
    ).toThrow('Fonte inesperada');
  });
});
import { runInNewContext } from 'node:vm';
