import { useState } from 'react';
import type { ImpressoraDisponivel } from '@contracts/perfil-loja';

type Props = Readonly<{ nome: string | null; aoAlterar: (nome: string | null) => void }>;
export function SeletorImpressora({ nome, aoAlterar }: Props): React.JSX.Element {
  const { lista, carregada, ocupado, mensagem, atualizar } = useImpressoras();
  const ausente = !!nome && !lista.some((p) => p.nome === nome);
  return (
    <section className="mt-5 rounded-xl border p-4" aria-label="Configuração da impressora">
      <h3 className="font-semibold">Impressora da loja</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        A impressora salva será usada para comandas e cardápio após você clicar em imprimir, sem
        abrir a seleção do Windows. Nenhum pedido é impresso sozinho.
      </p>
      <label className="campo-formulario mt-3">
        Impressora para comandas e cardápio
        <select
          className="entrada-formulario"
          disabled={ocupado}
          value={nome ?? ''}
          onChange={(e) => {
            aoAlterar(e.target.value || null);
          }}
        >
          <option value="">Escolher no diálogo do Windows a cada impressão</option>
          <OpcoesImpressora nome={nome} ausente={ausente} lista={lista} carregada={carregada} />
        </select>
      </label>
      <button
        type="button"
        className="botao-secundario mt-3"
        disabled={ocupado}
        onClick={() => {
          void atualizar();
        }}
      >
        {ocupado ? 'Buscando…' : 'Buscar / atualizar impressoras'}
      </button>
      {carregada && !lista.length ? (
        <p role="status" className="mt-2 text-sm">
          Nenhuma impressora encontrada. Instale-a no Windows e atualize a lista.
        </p>
      ) : null}
      {carregada && ausente ? (
        <p role="alert" className="mt-2 text-sm">
          A impressora escolhida não foi encontrada. Confira a instalação ou escolha outra; não
          trocaremos pela padrão automaticamente.
        </p>
      ) : null}
      {mensagem ? (
        <p role="alert" className="mt-2 text-sm">
          {mensagem}
        </p>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        Salve o perfil para aplicar a escolha. Impressoras PDF podem pedir onde salvar o arquivo.
        Confira a fila e o papel antes de repetir uma impressão.
      </p>
    </section>
  );
}
function OpcoesImpressora({
  nome,
  ausente,
  lista,
  carregada,
}: Readonly<{
  nome: string | null;
  ausente: boolean;
  lista: readonly ImpressoraDisponivel[];
  carregada: boolean;
}>): React.JSX.Element {
  return (
    <>
      {ausente && nome ? (
        <option value={nome}>
          {nome}
          {carregada ? ' · não encontrada' : ' · salva'}
        </option>
      ) : null}
      {lista.map((p) => (
        <option key={p.nome} value={p.nome}>
          {p.nomeExibido === p.nome ? p.nome : `${p.nomeExibido} · ${p.nome}`}
        </option>
      ))}
    </>
  );
}
function useImpressoras() {
  const [lista, definirLista] = useState<readonly ImpressoraDisponivel[]>([]);
  const [carregada, definirCarregada] = useState(false);
  const [ocupado, definirOcupado] = useState(false);
  const [mensagem, definirMensagem] = useState('');
  const atualizar = async () => {
    definirOcupado(true);
    definirMensagem('');
    try {
      const r = await window.painel.loja.impressoras();
      if (!r.ok) {
        definirMensagem(
          'Não consegui consultar as impressoras. Confira a instalação no Windows e tente atualizar a lista.',
        );
        return;
      }
      definirLista(r.valor);
      definirCarregada(true);
    } catch {
      definirMensagem('Não consegui consultar as impressoras agora. Sua escolha foi mantida.');
    } finally {
      definirOcupado(false);
    }
  };
  return { lista, carregada, ocupado, mensagem, atualizar };
}
