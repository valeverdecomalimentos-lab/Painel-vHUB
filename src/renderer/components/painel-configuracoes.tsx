import type { PaletaDestaque } from './previsualizacao-identidade';
import { PrevisualizacaoIdentidade } from './previsualizacao-identidade';
import { ConfiguracaoIa } from './configuracao-ia';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';

type PainelConfiguracoesProps = Readonly<{
  erroConfiguracaoAtendimento: string | null;
  nomeLoja: string;
  nomeLojaExibido: string;
  paletaDestaque: PaletaDestaque;
  onChangeNomeLoja: (nome: string) => void;
  onChangePaletaDestaque: (paleta: PaletaDestaque) => void;
}>;

export function PainelConfiguracoes(props: PainelConfiguracoesProps): React.JSX.Element {
  return (
    <div className="grid w-full max-w-5xl gap-5 lg:grid-cols-2">
      <PrevisualizacaoIdentidade {...props} />
      <ConfiguracaoAtendimento
        erroCarregamento={props.erroConfiguracaoAtendimento}
        nomeLoja={props.nomeLoja}
        onChangeNomeLoja={props.onChangeNomeLoja}
      />
      <ConfiguracaoIa />
    </div>
  );
}
