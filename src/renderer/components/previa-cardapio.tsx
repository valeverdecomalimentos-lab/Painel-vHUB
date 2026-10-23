import { criarPerfilLoja, type EstadoPerfilLoja } from '@contracts/perfil-loja';
import type { PublicacaoCardapio } from '@contracts/configuracao-atendimento';
import { descreverPratosCardapio } from '@contracts/pratos-cardapio';
type Props = Readonly<{ loja?: EstadoPerfilLoja; publicacao: PublicacaoCardapio; texto: string }>;
export function PreviaCardapio({ loja, publicacao, texto }: Props): React.JSX.Element {
  const perfil = loja?.perfil ?? criarPerfilLoja('Sua loja');
  return (
    <aside
      aria-label="Prévia para impressão"
      className="self-start rounded-2xl border bg-muted/30 p-4 xl:sticky xl:top-6"
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Prévia do cardápio · {perfil.formatoImpressao === 'a4' ? 'A4' : '80 mm'}
      </p>
      <div className="mx-auto max-w-sm rounded bg-white p-6 text-sm text-slate-900 shadow-sm">
        <header className="border-b border-dashed pb-4 text-center">
          {loja?.logoPreviewDataUrl ? (
            <img
              className="mx-auto mb-3 max-h-20 max-w-36 object-contain"
              src={loja.logoPreviewDataUrl}
              alt="Logo da loja no cardápio"
            />
          ) : null}
          <h3 className="text-lg font-bold">{perfil.nomeLoja}</h3>
          {[
            perfil.documento,
            perfil.endereco,
            perfil.telefone,
            perfil.whatsapp,
            perfil.email,
            perfil.horario,
          ]
            .filter(Boolean)
            .map((v, i) => (
              <p key={i} className="mt-1 text-xs">
                {v}
              </p>
            ))}
        </header>
        <p className="my-4 text-center font-semibold">
          Cardápio ·{' '}
          {publicacao.data ? publicacao.data.split('-').reverse().join('/') : 'Escolha a data'}
        </p>
        <p className="whitespace-pre-wrap leading-relaxed">
          {[texto, descreverPratosCardapio(publicacao.pratos ?? [])].filter(Boolean).join('\n\n') ||
            'Adicione os pratos e as informações do dia.'}
        </p>
        <footer className="mt-5 border-t border-dashed pt-3 text-center text-xs">
          {perfil.mensagemRodape}
          <p className="mt-2">Pedido sujeito à confirmação da loja.</p>
          <p className="mt-2 font-semibold">vHUB</p>
        </footer>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Esta prévia é do cardápio diário, não do pedido. Para imprimir o pedido recebido pelo
        WhatsApp, use Pedidos e cozinha → Visualizar comanda antes de imprimir. Prévia do rascunho.
        A impressão usa o perfil e o cardápio já salvos, não envia mensagens e não confirma pedidos.
      </p>
    </aside>
  );
}
