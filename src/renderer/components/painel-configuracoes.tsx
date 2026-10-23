import { useState } from 'react';
import type { EstadoPerfilLoja } from '@contracts/perfil-loja';
import { ConfiguracaoIa } from './configuracao-ia';
import { ConfiguracaoIaPedidoEditor } from './configuracao-ia-pedido';
import { PainelConsumer } from './painel-consumer';
import { EditorPerfilLoja } from './editor-perfil-loja';

type PainelConfiguracoesProps = Readonly<{
  loja: EstadoPerfilLoja;
  onSalvo: (estado: EstadoPerfilLoja) => void;
}>;

export function PainelConfiguracoes(props: PainelConfiguracoesProps): React.JSX.Element {
  const [aba, setAba] = useState('perfil');
  const abas = [
    ['perfil', 'Perfil da loja'],
    ['aparencia', 'Aparência'],
    ['ia', 'Inteligência artificial'],
    ['consumer', 'Consumer e backup'],
  ] as const;
  return (
    <div className="w-full space-y-5">
      <nav aria-label="Seções das configurações" className="barra-abas">
        {abas.map(([id, titulo]) => (
          <button
            key={id}
            aria-pressed={aba === id}
            className="botao-aba"
            type="button"
            onClick={() => {
              setAba(id);
            }}
          >
            {titulo}
          </button>
        ))}
      </nav>
      <div hidden={aba !== 'perfil' && aba !== 'aparencia'}>
        <EditorPerfilLoja
          inicial={props.loja}
          onSalvo={props.onSalvo}
          aba={aba === 'aparencia' ? 'aparencia' : 'perfil'}
        />
      </div>
      <div hidden={aba !== 'ia'}>
        <ConfiguracaoIa />
        <div className="mt-4">
          <ConfiguracaoIaPedidoEditor />
        </div>
      </div>
      <div hidden={aba !== 'consumer'}>
        <PainelConsumer />
      </div>
    </div>
  );
}
