import { useEffect, useId, useRef, type ReactNode } from 'react';

export function JanelaDetalhes({
  titulo,
  aoFechar,
  children,
}: Readonly<{
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
}>): React.JSX.Element {
  const dialogo = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  const fechar = (): void => {
    dialogo.current?.close();
    aoFechar();
  };
  useEffect(() => {
    const janela = dialogo.current;
    const origem = document.activeElement;
    janela?.showModal();
    return () => {
      if (janela?.open) janela.close();
      if (origem instanceof HTMLElement && origem.isConnected) origem.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialogo}
      aria-labelledby={tituloId}
      className="janela-detalhes"
      onCancel={(e) => {
        e.preventDefault();
        fechar();
      }}
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-card p-4 sm:p-6">
        <h2 id={tituloId} className="text-xl font-semibold">
          {titulo}
        </h2>
        <button
          type="button"
          className="botao-secundario"
          onClick={fechar}
          aria-label={`Fechar ${titulo}`}
        >
          Fechar
        </button>
      </header>
      <div className="p-4 sm:p-6">{children}</div>
    </dialog>
  );
}
