import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import type { PainelApi } from '@contracts/painel-api';

const apiTeste: PainelApi = {
  applicationInfo: () => Promise.resolve({ version: '0.1.0' }),
  atendimento: {
    conversasSuspensas: () => Promise.resolve({ ok: true, valor: [] }),
    retomarBot: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Conversa não configurada.' },
      }),
    configuracao: () =>
      Promise.resolve({ ok: true, valor: { configurada: false, nomeLoja: null } }),
    salvarConfiguracao: (entrada) =>
      Promise.resolve({ ok: true, valor: { configurada: true, nomeLoja: entrada.nomeLoja } }),
    importarImagemCardapio: () => Promise.resolve({ ok: true, valor: null }),
  },
  configuracaoIa: {
    status: () =>
      Promise.resolve({
        ok: true,
        valor: {
          protecaoDisponivel: true,
          gemini: { configurada: false, atualizadaEm: null },
          openai: { configurada: false, atualizadaEm: null },
        },
      }),
    salvar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Cofre indisponível no teste de renderer.' },
      }),
    remover: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Cofre indisponível no teste de renderer.' },
      }),
  },
  whatsapp: {
    status: () =>
      Promise.resolve({
        estado: 'desconectado',
        qrDataUrl: null,
        numeroConectado: null,
        ultimoErro: null,
        mensagensRecebidas: 0,
        ultimaMensagemRecebidaEm: null,
        atualizadoEm: new Date(0).toISOString(),
      }),
    iniciar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Operação real indisponível no teste de renderer.' },
      }),
    desconectar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Operação real indisponível no teste de renderer.' },
      }),
    enviarTeste: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Operação real indisponível no teste de renderer.' },
      }),
    aoMudarStatus: () => () => undefined,
  },
  consumer: {
    monitoramento: () =>
      Promise.resolve({
        ok: true,
        valor: {
          link: null,
          consultaFinanceiraHabilitada: false,
          verificadoEmMs: null,
          backupRemotoEmMs: null,
          backupImportadoEmMs: null,
          validade: 'data_desconhecida',
          erro: null,
        },
      }),
    salvarMonitoramento: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Fonte não configurada no teste.' },
      }),
    verificarAtualizacao: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Rede real indisponível no teste.' },
      }),
    credencial: () =>
      Promise.resolve({
        ok: true,
        valor: {
          fallbackConfigurado: false,
          principalConfigurada: false,
          protecaoDisponivel: true,
        },
      }),
    diagnosticar: () =>
      Promise.resolve({
        disponivel: false,
        versaoPrincipal: null,
        diretorioBinarios: null,
        detalhe: 'Firebird não disponível no ambiente de teste.',
      }),
    importarSnapshot: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Importação indisponível no teste de renderer.' },
      }),
    listarClientes: () => Promise.resolve({ ok: true, valor: { registros: [], snapshot: null } }),
    listarProdutos: () => Promise.resolve({ ok: true, valor: { registros: [], snapshot: null } }),
    obterPerfilCliente: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Perfil indisponível no teste de renderer.' },
      }),
    consultarDrive: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Rede real indisponível no teste de renderer.' },
      }),
    validarDownload: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Rede real indisponível no teste de renderer.' },
      }),
    sincronizarDrive: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Rede real indisponível no teste de renderer.' },
      }),
    salvarCredencial: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Cofre indisponível no teste de renderer.' },
      }),
    validarRestauracao: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Firebird indisponível no teste de renderer.' },
      }),
  },
};

Object.defineProperty(globalThis, 'painel', { configurable: true, value: apiTeste });

// Sem isto, um teste enxerga o DOM deixado pelo anterior e passa por engano.
afterEach(() => {
  cleanup();
});
