import { describe, expect, it } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { criarDocumentoCardapio } from './documento-cardapio';

const publicacao = { data: '2026-10-11', opcoesPedidos: 'Entrega com confirmação' };
describe('documento de impressão controlado', () => {
  it('inclui identidade, contatos, logo raster e confirmação humana em 80 mm', () => {
    const html = criarDocumentoCardapio(
      {
        ...criarPerfilLoja('Loja Teste'),
        telefone: '11999999999',
        endereco: 'Rua Teste',
        mensagemRodape: 'Obrigada!',
      },
      publicacao,
      'Pratos de hoje',
      'data:image/png;base64,AA==',
    );
    expect(html).toContain('Loja Teste');
    expect(html).toContain('Rua Teste');
    expect(html).toContain('11999999999');
    expect(html).toContain('alt="Logo da loja"');
    expect(html).toContain('width:72mm');
    expect(html).toContain('sujeitos à confirmação');
    expect(html).toContain("script-src 'none'");
  });
  it('escapa texto e não executa HTML fornecido pelo usuário; aceita A4', () => {
    const html = criarDocumentoCardapio(
      { ...criarPerfilLoja('Loja <teste>'), formatoImpressao: 'a4' },
      publicacao,
      '</pre><script>alert(1)</script>',
      null,
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('width:180mm');
  });
  it('não permite conteúdo remoto, SVG ou publicação inválida', () => {
    for (const imagem of ['http://logo', 'data:image/svg+xml;base64,AA=='])
      expect(() => criarDocumentoCardapio(criarPerfilLoja(), publicacao, '', imagem)).toThrow();
    expect(() =>
      criarDocumentoCardapio(criarPerfilLoja(), { ...publicacao, data: '' }, '', null),
    ).toThrow();
    expect(() =>
      criarDocumentoCardapio(criarPerfilLoja(), publicacao, 'x'.repeat(1025), null),
    ).toThrow();
  });
});
