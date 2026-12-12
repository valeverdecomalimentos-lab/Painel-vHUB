import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import type { PainelApi } from '@contracts/painel-api';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';

interface DialogoTeste {
  showModal: () => void;
  close: () => void;
  setAttribute: (nome: string, valor: string) => void;
  removeAttribute: (nome: string) => void;
}
const dialogos = (globalThis as unknown as { HTMLDialogElement: { prototype: DialogoTeste } })
  .HTMLDialogElement;
dialogos.prototype.showModal = function () {
  this.setAttribute('open', '');
};
dialogos.prototype.close = function () {
  this.removeAttribute('open');
};

const apiTeste: PainelApi = {
  campanhas: {
    consultar: () =>
      Promise.resolve({
        ok: true,
        valor: {
          destinatarios: [],
          campanhas: [],
          fonte: 'Nenhum snapshot importado',
          operadorAtual: 'Operador sintético',
          fonteVigente: false,
          whatsappPronto: false,
        },
      }),
    preparar: () =>
      Promise.resolve({ ok: false, erro: { codigo: 'TESTE', mensagem: 'Sem público de teste.' } }),
    testar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Canal de teste indisponível.' },
      }),
    comandar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Campanha de teste ausente.' },
      }),
  },
  pedidos: {
    previa: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Prévia de teste ausente.' },
      }),
    editar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Pedido de teste ausente.' },
      }),
    historico: () => Promise.resolve({ ok: true, valor: [] }),
    listar: () => Promise.resolve({ ok: true, valor: [] }),
    revisar: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Pedido de teste ausente.' },
      }),
    imprimir: () => Promise.resolve({ ok: true, valor: { estado: 'cancelada' } }),
  },
  loja: {
    impressoras: () => Promise.resolve({ ok: true, valor: [] }),
    perfil: () =>
      Promise.resolve({ ok: true, valor: { perfil: criarPerfilLoja(), logoPreviewDataUrl: null } }),
    salvarPerfil: (perfil) =>
      Promise.resolve({ ok: true, valor: { perfil, logoPreviewDataUrl: null } }),
    importarLogo: () => Promise.resolve({ ok: true, valor: null }),
    imprimirCardapio: () => Promise.resolve({ ok: true, valor: { estado: 'cancelada' } }),
  },
  applicationInfo: () => Promise.resolve({ version: '0.1.0' }),
  atendimento: {
    assumirAtendimento: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Conversa não configurada.' },
      }),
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
    pedido: () => Promise.resolve({ ok: true, valor: configuracaoIaPedidoInicial() }),
    salvarPedido: (valor) => Promise.resolve({ ok: true, valor }),
    testarPedido: () => Promise.resolve({ ok: true, valor: { disponivel: false } }),
    modelosGemini: () => Promise.resolve({ ok: true, valor: [] }),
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
    estadoPedido: () => Promise.resolve({ ok: true, valor: null }),
    prepararPedido: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Conferência indisponível no teste de renderer.' },
      }),
    publicarPedido: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Publicação indisponível no teste de renderer.' },
      }),
    estadoCatalogo: () => Promise.resolve({ ok: true, valor: null }),
    importarCatalogo: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Importação indisponível no teste de renderer.' },
      }),
    estadoParceiro: () =>
      Promise.resolve({ ok: true, valor: { configurada: false, revogada: false } }),
    emitirTokenParceiro: () =>
      Promise.resolve({
        ok: false,
        erro: { codigo: 'TESTE', mensagem: 'Emissão indisponível no teste de renderer.' },
      }),
    servicoParceiro: () => Promise.resolve({ ok: true, valor: { ativo: false, urls: null } }),
    iniciarServicoParceiro: () =>
      Promise.resolve({ ok: false, erro: { codigo: 'TESTE', mensagem: 'Serviço indisponível.' } }),
    pararServicoParceiro: () => Promise.resolve({ ok: true, valor: { ativo: false, urls: null } }),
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
