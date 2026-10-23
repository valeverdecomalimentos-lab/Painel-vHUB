import { beforeEach, expect, it, vi } from 'vitest';
import { registrarIaPedidos } from './registrar-ia-pedidos';
import { IA_MODELOS_GEMINI_LISTAR } from '@contracts/modelos-ia';
import { IA_PEDIDO_TESTAR, configuracaoIaPedidoInicial } from '@contracts/ia-pedido';
import { FalhaConsultaIa } from '@infrastructure/ia/falhas-consulta-ia';
const cenario = vi.hoisted(() => ({
  handlers: new Map<string, (e: unknown, valor?: unknown) => unknown>(),
  listar: vi.fn(),
  testar: vi.fn(),
  avisar: vi.fn(),
}));
vi.mock('electron', () => ({
  ipcMain: {
    handle: (canal: string, handler: (e: unknown, valor?: unknown) => unknown) =>
      cenario.handlers.set(canal, handler),
  },
}));
vi.mock('pino', () => ({ default: () => ({ warn: cenario.avisar }) }));
vi.mock('@infrastructure/configuracao', () => ({
  CofreCredenciaisIa: class {
    obter = vi.fn().mockResolvedValue('chave-sintetica');
  },
}));
vi.mock('@infrastructure/ia/catalogo-modelos-gemini', () => ({
  CatalogoModelosGemini: class {
    listar = cenario.listar;
  },
}));
vi.mock('@infrastructure/ia/provedor-pedido-http', () => ({
  ProvedorPedidoHttp: class {
    testar = cenario.testar;
  },
}));
const persistencia = {
  obterConfiguracaoIaPedido: vi.fn(),
  salvarConfiguracaoIaPedido: vi.fn(),
  reservarConsultaIaPedido: vi.fn(),
  reservarTesteIaPedido: vi.fn(),
};
const contexto = {
  lojaAtiva: vi.fn(),
  validarAtivo: vi.fn(),
  diretorioUsuario: 'perfil-sintetico',
};
beforeEach(() => {
  vi.resetAllMocks();
  cenario.handlers.clear();
  contexto.lojaAtiva.mockResolvedValue('loja');
  persistencia.obterConfiguracaoIaPedido.mockResolvedValue({
    ...configuracaoIaPedidoInicial(),
    modelo: 'gemini-sintetico',
  });
  persistencia.reservarTesteIaPedido.mockResolvedValue(true);
  cenario.listar.mockResolvedValue([{ id: 'gemini-sintetico', nome: 'Modelo' }]);
  cenario.testar.mockResolvedValue({ disponivel: true });
  registrarIaPedidos(persistencia, contexto);
});
it('catálogo só consulta após ação explícita, sem payload/loja fornecidos pelo renderer', async () => {
  expect(cenario.listar).not.toHaveBeenCalled();
  expect(
    await cenario.handlers.get(IA_MODELOS_GEMINI_LISTAR)?.(null, { loja: 'outra' }),
  ).toMatchObject({ ok: false });
  expect(cenario.listar).not.toHaveBeenCalled();
  expect(await cenario.handlers.get(IA_MODELOS_GEMINI_LISTAR)?.(null)).toMatchObject({
    ok: true,
    valor: [{ id: 'gemini-sintetico' }],
  });
  expect(persistencia.reservarTesteIaPedido).not.toHaveBeenCalled();
  expect(cenario.testar).not.toHaveBeenCalled();
});
it('mostra falta de chave classificada e recusa aplicação encerrada', async () => {
  cenario.listar.mockRejectedValue(new FalhaConsultaIa('CHAVE_AUSENTE'));
  expect(await cenario.handlers.get(IA_MODELOS_GEMINI_LISTAR)?.(null)).toMatchObject({
    ok: false,
    erro: { codigo: 'CHAVE_AUSENTE' },
  });
  cenario.listar.mockClear();
  contexto.validarAtivo.mockImplementation(() => {
    throw new Error('encerrada');
  });
  expect(await cenario.handlers.get(IA_MODELOS_GEMINI_LISTAR)?.(null)).toMatchObject({ ok: false });
  expect(cenario.listar).not.toHaveBeenCalled();
});
it('teste continua limitado, só usa configuração salva e libera trava após falha', async () => {
  persistencia.reservarTesteIaPedido.mockResolvedValueOnce(false);
  expect(await cenario.handlers.get(IA_PEDIDO_TESTAR)?.(null)).toMatchObject({
    ok: false,
    erro: { codigo: 'LIMITE_LOCAL' },
  });
  expect(cenario.testar).not.toHaveBeenCalled();
  expect(await cenario.handlers.get(IA_PEDIDO_TESTAR)?.(null)).toEqual({
    ok: true,
    valor: { disponivel: true },
  });
  expect(cenario.testar).toHaveBeenCalledWith(
    expect.objectContaining({ modelo: 'gemini-sintetico' }),
    expect.objectContaining({ mensagem: expect.stringContaining('Prato Sintético') }),
  );
  expect(persistencia.reservarTesteIaPedido).toHaveBeenCalledWith('loja', expect.any(String));
});
it('modelo ausente não consome reserva e erro bruto não sai pelo IPC/log', async () => {
  persistencia.obterConfiguracaoIaPedido.mockResolvedValueOnce(configuracaoIaPedidoInicial());
  expect(await cenario.handlers.get(IA_PEDIDO_TESTAR)?.(null)).toMatchObject({
    ok: false,
    erro: { codigo: 'MODELO_INVALIDO' },
  });
  expect(persistencia.reservarTesteIaPedido).not.toHaveBeenCalled();
  cenario.listar.mockRejectedValue(new Error('SEGREDO-SINTETICO'));
  const resultado = await cenario.handlers.get(IA_MODELOS_GEMINI_LISTAR)?.(null);
  expect(JSON.stringify([resultado, cenario.avisar.mock.calls])).not.toContain('SEGREDO-SINTETICO');
});
