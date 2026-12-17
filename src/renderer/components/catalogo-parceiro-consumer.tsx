import { useEffect, useState } from 'react';
import type { EstadoCatalogoConsumer } from '@contracts/catalogo-exportado-consumer';

export function CatalogoParceiroConsumer(): React.JSX.Element {
  const [estado, definirEstado] = useState<EstadoCatalogoConsumer | null>(null);
  const [ocupado, definirOcupado] = useState(false);
  const [mensagem, definirMensagem] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    void window.painel.consumer
      .estadoCatalogo()
      .then((resultado) => {
        if (!ativo) return;
        if (resultado.ok) definirEstado(resultado.valor);
        else definirMensagem(resultado.erro.mensagem);
      })
      .catch(() => {
        if (ativo) definirMensagem('Não foi possível consultar o cardápio exportado.');
      });
    return () => {
      ativo = false;
    };
  }, []);
  async function importar(): Promise<void> {
    definirOcupado(true);
    definirMensagem(null);
    try {
      const resultado = await window.painel.consumer.importarCatalogo();
      if (resultado.ok && resultado.valor) {
        definirEstado(resultado.valor);
        definirMensagem('Cardápio importado para esta loja. Confira os valores antes de publicar.');
      } else if (!resultado.ok) definirMensagem(resultado.erro.mensagem);
    } catch {
      definirMensagem('Importação não confirmada. Consulte o estado antes de repetir.');
    } finally {
      definirOcupado(false);
    }
  }
  return (
    <div className="mt-3 rounded-md border border-border p-3 text-sm">
      <p className="font-medium">Cardápio exportado do Consumer</p>
      <p className="mt-1 text-muted-foreground">
        Preços e códigos vêm da planilha exportada; a importação é manual e provisória.
      </p>
      <ResumoCatalogo estado={estado} />
      <button
        className="mt-3 rounded-md border border-border px-3 py-2 disabled:opacity-50"
        disabled={ocupado}
        onClick={() => {
          void importar();
        }}
        type="button"
      >
        {ocupado ? 'Importando...' : 'Importar planilha .xlsx do Consumer'}
      </button>
      {mensagem ? (
        <p className="mt-2" role="status">
          {mensagem}
        </p>
      ) : null}
    </div>
  );
}

function ResumoCatalogo({ estado }: Readonly<{ estado: EstadoCatalogoConsumer | null }>) {
  return (
    <p className="mt-2">
      {estado
        ? `${String(estado.quantidadeProdutos)} produtos · importado em ${new Date(estado.importadoEm).toLocaleString('pt-BR')} · SHA-256 ${estado.sha256.slice(0, 12)}…`
        : 'Nenhum cardápio exportado foi importado nesta loja.'}
    </p>
  );
}
