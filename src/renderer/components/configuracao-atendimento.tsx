import { useEffect, useState } from 'react';
import type {
  ImagemCardapioImportada,
  ImagemCardapio,
  EntradaConfiguracaoAtendimento,
  EstadoConfiguracaoAtendimento,
} from '@contracts/configuracao-atendimento';
import { EditorMenuAtendimento } from './editor-menu-atendimento';
import { EditorPublicacaoCardapio } from './editor-publicacao-cardapio';
import type { PublicacaoCardapio } from '@contracts/configuracao-atendimento';

type ConfiguracaoAtendimentoProps = Readonly<{
  erroCarregamento?: string | null;
  nomeLoja: string;
  onChangeNomeLoja: (nome: string) => void;
}>;

// Estado de identidade e cardápio pertence à mesma configuração persistida.
// eslint-disable-next-line max-lines-per-function
export function ConfiguracaoAtendimento({
  erroCarregamento = null,
  nomeLoja,
  onChangeNomeLoja,
}: ConfiguracaoAtendimentoProps): React.JSX.Element {
  const operacao = useConfiguracaoAtendimento(nomeLoja);
  const mensagem = operacao.mensagem ?? erroCarregamento;

  return (
    <section
      aria-labelledby="configuracao-atendimento"
      className="rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <p className="text-sm font-medium text-primary">Atendimento automático</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight" id="configuracao-atendimento">
        Menu e cardápio do atendimento
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Este nome aparece na saudação enviada quando o cliente inicia uma conversa.
      </p>
      <label className="mt-4 block text-sm font-medium" htmlFor="nome-loja-atendimento">
        Nome operacional da loja
      </label>
      <input
        className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        id="nome-loja-atendimento"
        maxLength={80}
        onChange={(evento) => {
          onChangeNomeLoja(evento.target.value);
        }}
        value={nomeLoja}
      />
      <EditorMenuAtendimento
        nomeLoja={nomeLoja}
        valor={operacao.personalizacao}
        onChange={operacao.setPersonalizacao}
      />
      <EditorPublicacaoCardapio
        valor={operacao.publicacao}
        onChange={operacao.definirPublicacao}
        ocupado={operacao.ocupado}
      />
      <label className="mt-4 block text-sm font-medium" htmlFor="cardapio-texto">
        Cardápio do dia
      </label>
      <textarea
        className="mt-2 min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        id="cardapio-texto"
        maxLength={1_024}
        onChange={(evento) => {
          operacao.setCardapioTexto(evento.target.value);
        }}
        placeholder="Ex.: Café da manhã: pão de queijo, café e suco."
        value={operacao.cardapioTexto}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Enviado com a imagem como legenda quando o cliente escolher a opção 1 do menu.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          className="rounded-md border border-input px-3 py-2 text-sm disabled:opacity-50"
          disabled={operacao.ocupado}
          onClick={() => {
            void operacao.importarImagem();
          }}
          type="button"
        >
          Importar imagem
        </button>
        {operacao.imagem === null ? null : (
          <>
            <span className="text-sm text-muted-foreground">{operacao.imagem.nomeArquivo}</span>
            <button
              className="text-sm text-destructive"
              disabled={operacao.ocupado}
              onClick={() => {
                operacao.removerImagem();
              }}
              type="button"
            >
              Remover
            </button>
          </>
        )}
      </div>
      {!operacao.imagem?.previewDataUrl ? null : (
        <img
          alt="Prévia do cardápio"
          className="mt-3 max-h-72 rounded-md border border-border object-contain"
          src={operacao.imagem.previewDataUrl}
        />
      )}
      <button
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={
          operacao.ocupado || nomeLoja.trim().length === 0 || publicacaoIncompleta(operacao)
        }
        onClick={() => {
          void operacao.salvar();
        }}
        type="button"
      >
        Salvar e habilitar menu
      </button>
      {mensagem === null ? null : (
        <p className="mt-3 text-sm" role="status">
          {mensagem}
        </p>
      )}
    </section>
  );
}

function useConfiguracaoAtendimento(nomeLoja: string) {
  const [ocupado, setOcupado] = useState(false);
  const [carregada, setCarregada] = useState(false);
  const [personalizacao, setPersonalizacao] = useState<
    Pick<EntradaConfiguracaoAtendimento, 'saudacao' | 'rotulos'>
  >({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [cardapioTexto, setCardapioTexto] = useState('');
  const [publicacao, definirPublicacao] = useState<PublicacaoCardapio>({
    data: '',
    opcoesPedidos: '',
  });
  const imagemCardapio = useImagemCardapio(setMensagem, setOcupado);

  useEffect(() => {
    let ativa = true;
    void carregarAtendimento(
      () => ativa,
      (estado) => {
        setCardapioTexto(estado.cardapioTexto ?? '');
        definirPublicacao(estado.publicacaoCardapio ?? { data: '', opcoesPedidos: '' });
        setPersonalizacao({
          saudacao: estado.saudacao ?? '',
          rotulos: estado.rotulos ?? {},
        });
        const atual = estado.cardapioImagem;
        if (atual) imagemCardapio.definir({ ...atual, previewDataUrl: '' });
        setCarregada(true);
      },
      setMensagem,
    );
    return () => {
      ativa = false;
    };
  }, []);

  const entrada = {
    publicacaoCardapio: publicacao.data ? publicacao : null,
    ...personalizacao,
    cardapioImagem: imagemPersistida(imagemCardapio.imagem),
    cardapioTexto,
    nomeLoja,
  };

  return {
    publicacao,
    definirPublicacao,
    cardapioTexto,
    imagem: imagemCardapio.imagem,
    importarImagem: imagemCardapio.importar,
    mensagem,
    ocupado: ocupado || !carregada,
    personalizacao,
    setPersonalizacao,
    removerImagem: imagemCardapio.remover,
    salvar: () => salvarAtendimento(entrada, setMensagem, setOcupado),
    setCardapioTexto,
  };
}

async function carregarAtendimento(
  ativa: () => boolean,
  receber: (estado: EstadoConfiguracaoAtendimento) => void,
  definirMensagem: (mensagem: string) => void,
): Promise<void> {
  try {
    const resultado = await window.painel.atendimento.configuracao();
    if (!ativa()) return;
    if (resultado.ok) receber(resultado.valor);
    else definirMensagem(resultado.erro.mensagem);
  } catch {
    if (ativa())
      definirMensagem(
        'Não foi possível carregar o menu. Reabra esta página para tentar novamente.',
      );
  }
}

function imagemPersistida(imagem: ImagemCardapioImportada | null): ImagemCardapio | null {
  return imagem === null ? null : { arquivoId: imagem.arquivoId, nomeArquivo: imagem.nomeArquivo };
}
function publicacaoIncompleta(operacao: ReturnType<typeof useConfiguracaoAtendimento>): boolean {
  return (
    !operacao.publicacao.data &&
    (operacao.cardapioTexto.trim().length > 0 ||
      operacao.imagem !== null ||
      operacao.publicacao.opcoesPedidos.trim().length > 0)
  );
}

async function salvarAtendimento(
  entrada: EntradaConfiguracaoAtendimento,
  setMensagem: (mensagem: string | null) => void,
  setOcupado: (ocupado: boolean) => void,
): Promise<void> {
  setOcupado(true);
  setMensagem(null);
  try {
    const resultado = await window.painel.atendimento.salvarConfiguracao(entrada);
    setMensagem(
      resultado.ok ? 'Atendimento automático configurado para esta loja.' : resultado.erro.mensagem,
    );
  } catch {
    setMensagem('Não foi possível salvar a configuração do atendimento.');
  } finally {
    setOcupado(false);
  }
}

function useImagemCardapio(
  setMensagem: (mensagem: string | null) => void,
  setOcupado: (ocupado: boolean) => void,
) {
  const [imagem, definir] = useState<ImagemCardapioImportada | null>(null);
  async function importar(): Promise<void> {
    setOcupado(true);
    setMensagem(null);
    try {
      const resultado = await window.painel.atendimento.importarImagemCardapio();
      if (!resultado.ok) setMensagem(resultado.erro.mensagem);
      else if (resultado.valor !== null) definir(resultado.valor);
    } catch {
      setMensagem('Não foi possível importar a imagem do cardápio.');
    } finally {
      setOcupado(false);
    }
  }

  const remover = (): void => {
    definir(null);
  };
  return { definir, imagem, importar, remover };
}
