import { expect, it, vi } from 'vitest';
import { IdentificarContatosAtendimento } from './identificar-contatos-atendimento';
import { rotuloContatoAtendimento } from '@contracts/identidade-contato-atendimento';
it('mostra nome por telefone verificado, ou telefone exato; nunca converte LID em número', async () => {
  const persistencia = {
    obterTelefoneContato: vi
      .fn()
      .mockResolvedValueOnce('5511999999999')
      .mockResolvedValueOnce('5511888888888')
      .mockResolvedValueOnce(null),
    registrarTelefoneContato: vi.fn(),
  };
  const nomes = vi.fn().mockResolvedValue(new Map([['5511999999999', 'Pessoa Sintética']]));
  const identificacao = new IdentificarContatosAtendimento(persistencia, nomes, () => ({
    lojaId: null,
    adapter: null,
  }));
  const lista = await identificacao.consultar('loja', ['11@lid', '22@lid', '33@lid']);
  expect(nomes).toHaveBeenCalledExactlyOnceWith('loja', ['5511999999999', '5511888888888']);
  expect(lista.map((i, n) => rotuloContatoAtendimento(`${String(n)}@lid`, i))).toEqual([
    'Pessoa Sintética',
    '5511888888888',
    'Contato sem telefone verificado',
  ]);
  expect(persistencia.registrarTelefoneContato).not.toHaveBeenCalled();
});
it('falha do Consumer preserva telefone sem expor erro ou consultar IA', async () => {
  const persistencia = {
    obterTelefoneContato: vi.fn().mockResolvedValue('5511999999999'),
    registrarTelefoneContato: vi.fn(),
  };
  const identificacao = new IdentificarContatosAtendimento(
    persistencia,
    vi.fn().mockRejectedValue(new Error('SEGREDO-SINTETICO')),
    () => ({ lojaId: null, adapter: null }),
  );
  expect(await identificacao.consultar('loja', ['1@lid'])).toEqual([
    { nome: null, telefone: '5511999999999' },
  ]);
});
it('captura associação apenas da sessão e loja originais; mantém chave interna LID', async () => {
  const persistencia = {
    obterTelefoneContato: vi.fn(),
    registrarTelefoneContato: vi.fn().mockResolvedValue(undefined),
  };
  let lojaId: string | null = 'loja';
  const adapter = {
    obterTelefoneVerificado: vi.fn().mockResolvedValue('5511999999999'),
    obterIdentificadorSessao: () => 's1',
  };
  const identificacao = new IdentificarContatosAtendimento(persistencia, vi.fn(), () => ({
    lojaId,
    adapter,
  }));
  await identificacao.registrarEntrada('loja', '12@lid');
  expect(persistencia.registrarTelefoneContato).toHaveBeenCalledExactlyOnceWith(
    'loja',
    '12@lid',
    '5511999999999',
  );
  adapter.obterTelefoneVerificado.mockImplementationOnce(() => {
    lojaId = 'outra';
    return Promise.resolve('5511888888888');
  });
  await identificacao.registrarEntrada('loja', '13@lid');
  expect(persistencia.registrarTelefoneContato).toHaveBeenCalledTimes(1);
});
