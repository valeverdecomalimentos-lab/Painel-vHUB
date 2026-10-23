import type { ImagemCardapioImportada } from '@contracts/configuracao-atendimento';
type Props = Readonly<{
  imagem: ImagemCardapioImportada | null;
  ocupado: boolean;
  importar: () => Promise<void>;
  remover: () => void;
}>;
export function EditorImagemCardapio({
  imagem,
  ocupado,
  importar,
  remover,
}: Props): React.JSX.Element {
  return (
    <div className="mt-4 rounded-xl border border-dashed bg-muted/20 p-4">
      <p className="text-sm font-medium">Imagem do cardápio</p>
      <p className="mt-1 text-xs text-muted-foreground">
        PNG, JPG ou WEBP. O WhatsApp envia a imagem junto com a legenda publicada.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          className="botao-secundario"
          disabled={ocupado}
          onClick={() => {
            void importar();
          }}
          type="button"
        >
          Importar imagem
        </button>
        {imagem ? (
          <>
            <span className="text-sm text-muted-foreground">{imagem.nomeArquivo}</span>
            <button
              className="text-sm text-destructive"
              disabled={ocupado}
              onClick={remover}
              type="button"
            >
              Remover
            </button>
          </>
        ) : null}
      </div>
      {imagem?.previewDataUrl ? (
        <img
          alt="Prévia do cardápio"
          className="mt-3 max-h-72 rounded-lg border object-contain"
          src={imagem.previewDataUrl}
        />
      ) : null}
    </div>
  );
}
