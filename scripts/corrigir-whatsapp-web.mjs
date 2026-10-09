#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ_PROJETO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAIZ_PACOTE = join(RAIZ_PROJETO, 'node_modules', 'whatsapp-web.js');
const ARQUIVO_CLIENTE = join(RAIZ_PACOTE, 'src', 'Client.js');
const ARQUIVO_INJECAO = join(RAIZ_PACOTE, 'src', 'util', 'Injected', 'Utils.js');
const VERSAO_SUPORTADA = '1.34.7';

const ESPERA_DEBUG_VULNERAVEL = `        let start = Date.now();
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
        }`;

const ESPERA_DEBUG_CORRIGIDA = `        await this.pupPage.waitForFunction(
            'window.Debug?.VERSION != undefined',
            { timeout: this.options.authTimeoutMs },
        );`;

const ESPERA_INJECAO_VULNERAVEL = `                    let start = Date.now();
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
                    }`;

const ESPERA_INJECAO_CORRIGIDA = `                    await this.pupPage.waitForFunction(
                        'window.WWebJS != undefined',
                        { timeout: 30000 },
                    );`;

const ORDEM_OUVINTE_VULNERAVEL = `        await this.inject();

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

const ORDEM_OUVINTE_CORRIGIDA = `        this.pupPage.on('framenavigated', async (frame) => {
            if (frame.url().includes('post_logout=1') || this.lastLoggedOut) {
                this.emit(Events.DISCONNECTED, 'LOGOUT');
                await this.authStrategy.logout();
                await this.authStrategy.beforeBrowserInitialized();
                await this.authStrategy.afterBrowserInitialized();
                this.lastLoggedOut = false;
            }
            await this.inject();
        });

        await this.inject();`;

const CORRECOES = [
  {
    corrigido: ESPERA_DEBUG_CORRIGIDA,
    nome: 'espera do Debug.VERSION',
    vulneravel: ESPERA_DEBUG_VULNERAVEL,
  },
  {
    corrigido: ESPERA_INJECAO_CORRIGIDA,
    nome: 'espera da injecao WWebJS',
    vulneravel: ESPERA_INJECAO_VULNERAVEL,
  },
  {
    corrigido: ORDEM_OUVINTE_CORRIGIDA,
    nome: 'ordem do ouvinte de navegacao',
    vulneravel: ORDEM_OUVINTE_VULNERAVEL,
  },
];

function contarOcorrencias(codigo, trecho) {
  return codigo.split(trecho).length - 1;
}

function aplicarCorrecao(codigo, correcao) {
  const corrigidos = contarOcorrencias(codigo, correcao.corrigido);
  if (corrigidos > 1) throw new Error(`Fonte inesperada em ${correcao.nome}.`);
  if (corrigidos === 1) {
    const restante = codigo.replace(correcao.corrigido, '');
    if (contarOcorrencias(restante, correcao.vulneravel) !== 0) {
      throw new Error(`Fonte inesperada em ${correcao.nome}.`);
    }
    return codigo;
  }
  if (contarOcorrencias(codigo, correcao.vulneravel) !== 1) {
    throw new Error(`Fonte inesperada em ${correcao.nome}.`);
  }
  return codigo.replace(correcao.vulneravel, correcao.corrigido);
}

export function corrigirFonteWhatsappWeb(codigo) {
  const fimLinha = codigo.includes('\r\n') ? '\r\n' : '\n';
  let normalizado = codigo.replaceAll('\r\n', '\n');
  for (const correcao of CORRECOES) normalizado = aplicarCorrecao(normalizado, correcao);
  return normalizado.replaceAll('\n', fimLinha);
}

const SERIALIZACAO_VULNERAVEL = `        const msg = message.serialize();`;
const SERIALIZACAO_CORRIGIDA = `        const msg = message.serialize();
        msg.id = Object.assign({}, msg.id, {
            _serialized: message.id._serialized || message.id.toString(),
        });`;

export function corrigirInjecaoWhatsappWeb(codigo) {
  const fimLinha = codigo.includes('\r\n') ? '\r\n' : '\n';
  let normalizado = codigo.replaceAll('\r\n', '\n');
  normalizado = aplicarCorrecao(normalizado, {
    nome: 'serializacao da chave da mensagem',
    vulneravel: SERIALIZACAO_VULNERAVEL,
    corrigido: SERIALIZACAO_CORRIGIDA,
  });
  normalizado = aplicarCorrecao(normalizado, {
    nome: 'consulta da mensagem enviada pela chave canonica',
    vulneravel: '.Msg.get(newMsgKey._serialized);',
    corrigido: '.Msg.get(newMsgKey.toString());',
  });
  return normalizado.replaceAll('\n', fimLinha);
}

async function executar() {
  const pacote = JSON.parse(await readFile(join(RAIZ_PACOTE, 'package.json'), 'utf8'));
  if (pacote.version !== VERSAO_SUPORTADA) {
    throw new Error(
      `whatsapp-web.js ${pacote.version} nao possui correcao homologada; esperado ${VERSAO_SUPORTADA}.`,
    );
  }
  const atual = await readFile(ARQUIVO_CLIENTE, 'utf8');
  const corrigido = corrigirFonteWhatsappWeb(atual);
  const injecaoAtual = await readFile(ARQUIVO_INJECAO, 'utf8');
  const injecaoCorrigida = corrigirInjecaoWhatsappWeb(injecaoAtual);
  if (corrigido !== atual) await writeFile(ARQUIVO_CLIENTE, corrigido, 'utf8');
  if (injecaoCorrigida !== injecaoAtual) await writeFile(ARQUIVO_INJECAO, injecaoCorrigida, 'utf8');
  console.log('[postinstall] Compatibilidade de navegacao e chaves do whatsapp-web.js verificada.');
}

const executadoDiretamente = process.argv[1]
  ? resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  : false;

if (executadoDiretamente) {
  executar().catch((erro) => {
    console.error('[postinstall] Falha ao corrigir whatsapp-web.js:', erro.message);
    process.exitCode = 1;
  });
}
