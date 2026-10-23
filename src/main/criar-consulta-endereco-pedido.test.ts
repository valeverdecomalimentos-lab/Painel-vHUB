import { describe, expect, it, vi } from 'vitest';
import { criarConsultaEnderecoPedido } from './criar-consulta-endereco-pedido';
import { criarConsultaFinanceiraWhatsapp } from './criar-consulta-financeira-whatsapp';
function preparar() {
  let sessaoId = 'sessao:1';
  let loja = 'loja';
  const adapter = {
    obterIdentificadorSessao: () => sessaoId,
    obterTelefoneVerificado: vi.fn(() => Promise.resolve('5511999999999')),
  };
  const consultar = vi.fn(() =>
    Promise.resolve({
      endereco: 'Rua Sintética, 10',
      validaAteEmMs: Date.now() + 10000,
    }),
  );
  const fonte = { sessao: () => ({ lojaId: loja, adapter }), consultar, registrarFalha: vi.fn() };
  return {
    adapter,
    fonte,
    consultar,
    trocarSessao: () => {
      sessaoId = 'sessao:2';
    },
    trocarLoja: () => {
      loja = 'outra';
    },
  };
}
describe('endereço restrito à identidade atual do WhatsApp', () => {
  it('consulta por telefone verificado, não por nome ou dígitos do LID', async () => {
    const c = preparar();
    expect(
      await criarConsultaEnderecoPedido(c.fonte)({ lojaId: 'loja', contatoId: '987654321@lid' }),
    ).toMatchObject({ endereco: 'Rua Sintética, 10', sessaoCanalId: 'sessao:1' });
    expect(c.consultar).toHaveBeenCalledWith('loja', '5511999999999');
    expect(c.adapter.obterTelefoneVerificado).toHaveBeenCalledWith('987654321@lid');
  });
  it.each(['sessao', 'loja'])(
    'descarta resultado se %s mudar durante a consulta',
    async (troca) => {
      const c = preparar();
      c.consultar.mockImplementation(() => {
        if (troca === 'sessao') c.trocarSessao();
        else c.trocarLoja();
        return Promise.resolve({ endereco: 'Rua Privada', validaAteEmMs: Date.now() + 10000 });
      });
      expect(
        await criarConsultaEnderecoPedido(c.fonte)({ lojaId: 'loja', contatoId: '987654321@lid' }),
      ).toBeUndefined();
    },
  );
  it('falha, expiração e telefone não verificado não disponibilizam endereço', async () => {
    const c = preparar();
    c.consultar.mockRejectedValueOnce(new Error('Erro privado'));
    const consultar = criarConsultaEnderecoPedido(c.fonte);
    expect(await consultar({ lojaId: 'loja', contatoId: 'lid' })).toBeUndefined();
    c.consultar.mockResolvedValueOnce({
      endereco: 'Rua Privada',
      validaAteEmMs: Date.now() - 1000,
    });
    expect(await consultar({ lojaId: 'loja', contatoId: 'lid' })).toBeUndefined();
    c.adapter.obterTelefoneVerificado.mockResolvedValueOnce('');
    expect(await consultar({ lojaId: 'loja', contatoId: 'lid' })).toBeUndefined();
    expect(c.consultar).toHaveBeenCalledTimes(2);
    expect(c.fonte.registrarFalha).toHaveBeenCalledExactlyOnceWith('ENDERECO_PEDIDO_INDISPONIVEL');
  });
});
it('extração da consulta financeira conserva o gate de sessão antes e depois da leitura', async () => {
  const c = preparar();
  const consultar = vi.fn(() => Promise.resolve({ texto: 'Saldo sintético', exigeHumano: false }));
  const fonte = { ...c.fonte, consultar, registrarFalha: vi.fn() };
  const financeira = criarConsultaFinanceiraWhatsapp(fonte);
  const pedido = { lojaId: 'loja', contatoId: '987654321@lid', tipo: 'saldo' as const };
  expect(await financeira(pedido)).toMatchObject({
    texto: 'Saldo sintético',
    sessaoCanalId: 'sessao:1',
  });
  expect(consultar).toHaveBeenCalledWith({ ...pedido, contatoId: '5511999999999' });
  consultar.mockImplementationOnce(() => {
    c.trocarSessao();
    return Promise.resolve({ texto: 'Saldo privado', exigeHumano: false });
  });
  const resposta = await financeira(pedido);
  expect(resposta.exigeHumano).toBe(true);
  expect(resposta.texto).not.toContain('Saldo privado');
});
