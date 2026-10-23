import { useEffect, useState } from 'react';
import type { PreviaPedido } from '@contracts/previa-pedido';
export function PreviaComanda({
  id,
  revisao,
}: Readonly<{ id: string; revisao: number }>): React.JSX.Element {
  const [aberta, abrir] = useState(false);
  const [documento, definirDocumento] = useState<PreviaPedido>();
  const [mensagem, definirMensagem] = useState('');
  useEffect(() => {
    if (!aberta) return;
    let ativa = true;
    definirDocumento(undefined);
    definirMensagem('Carregando a comanda salva…');
    void window.painel.pedidos
      .previa({ id, revisao })
      .then((r) => {
        if (!ativa) return;
        if (r.ok) {
          definirDocumento(r.valor);
          definirMensagem('');
        } else definirMensagem(r.erro.mensagem);
      })
      .catch(() => {
        if (ativa) definirMensagem('Prévia indisponível. Atualize o pedido.');
      });
    return () => {
      ativa = false;
    };
  }, [aberta, id, revisao]);
  return (
    <section className="mt-3" aria-label="Prévia da comanda da cozinha">
      <button
        type="button"
        className="botao-secundario"
        aria-expanded={aberta}
        onClick={() => {
          abrir(!aberta);
        }}
      >
        {aberta ? 'Ocultar prévia da comanda' : 'Visualizar comanda antes de imprimir'}
      </button>
      {aberta ? (
        <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
          <p className="mb-2 text-sm font-semibold">
            Prévia da comanda · {documento?.formato === 'a4' ? 'A4' : '80 mm'}
          </p>
          <p className="mb-3 text-xs">
            Visualizar não imprime, não envia mensagens nem confirma recebimento.
          </p>
          {mensagem ? <p role="status">{mensagem}</p> : null}
          {documento ? <DocumentoComanda documento={documento} /> : null}
        </div>
      ) : null}
    </section>
  );
}
function DocumentoComanda({ documento }: Readonly<{ documento: PreviaPedido }>): React.JSX.Element {
  return (
    <iframe
      title="Comanda para cozinha"
      sandbox=""
      srcDoc={documento.html}
      className="mx-auto block h-[650px] max-w-full bg-white"
      style={{ width: documento.formato === 'a4' ? '210mm' : '80mm' }}
    />
  );
}
