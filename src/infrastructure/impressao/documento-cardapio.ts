import { validarPerfilLoja, type PerfilLoja } from '@contracts/perfil-loja';
import {
  validarPublicacaoCardapio,
  type PublicacaoCardapio,
} from '@domains/atendimento/publicacao-cardapio';
import { descreverPratosCardapio } from '@domains/atendimento/pratos-cardapio';
import { criarDocumentoLoja } from './documento-loja';

export function criarDocumentoCardapio(
  perfil: PerfilLoja,
  publicacao: PublicacaoCardapio,
  texto: string,
  logo: string | null,
): string {
  const loja = validarPerfilLoja(perfil);
  const cardapio = validarPublicacaoCardapio(publicacao);
  if (!cardapio || texto.length > 1024) throw new Error('Publicação inválida para impressão.');
  const pratos = descreverPratosCardapio(cardapio.pratos ?? []);
  return criarDocumentoLoja(
    loja,
    {
      titulo: 'Cardápio',
      subtitulo: `Cardápio · ${cardapio.data.split('-').reverse().join('/')}`,
      texto: [texto, pratos, 'Disponibilidade e pedido sujeitos à confirmação da loja.']
        .filter(Boolean)
        .join('\n\n'),
    },
    logo,
  );
}
