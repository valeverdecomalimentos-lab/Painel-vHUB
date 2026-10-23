import { useState } from 'react';
import type { PratoCardapio } from '@contracts/pratos-cardapio';
import { EditorAlternativasPrato } from './editor-alternativas-prato';
import { JanelaDetalhes } from './janela-detalhes';

type Props = Readonly<{
  pratos: readonly PratoCardapio[];
  onChange: (pratos: readonly PratoCardapio[]) => void;
  ocupado: boolean;
}>;
export function EditorPratosCardapio({ pratos, onChange, ocupado }: Props): React.JSX.Element {
  const [aberto, abrir] = useState<string | null>(null);
  const adicionar = (): void => {
    const id = crypto.randomUUID();
    onChange([
      ...pratos,
      {
        id,
        nome: '',
        publicado: true,
        acompanhamentos: ['Arroz', 'Feijão'],
        incluiGuarnicao: false,
        opcoesGuarnicao: ['Batata frita', 'Aipim'],
        opcoesSalada: ['Verde', 'Mista'],
      },
    ]);
    abrir(id);
  };
  return (
    <fieldset className="mt-5 space-y-4" disabled={ocupado}>
      <legend className="text-lg font-semibold">Pratos do dia</legend>
      <p className="text-sm text-muted-foreground">
        Monte cada prato em um slot. A salada está incluída; guarnição extra depende do prato. Uma
        alternativa por campo, com numeração e nomes editáveis.
      </p>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3">
        <p className="text-sm">
          {pratos.length} slots · {pratos.filter((p) => p.publicado).length} publicados
        </p>
        <button
          className="botao-primario"
          type="button"
          disabled={pratos.length >= 20}
          onClick={adicionar}
        >
          Adicionar prato
        </button>
      </div>
      {pratos.length === 0 ? (
        <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
          Seu cardápio ainda não tem pratos estruturados. A imagem e o texto atuais continuam
          preservados.
        </p>
      ) : null}
      <SlotsPratos pratos={pratos} onChange={onChange} ocupado={ocupado} abrir={abrir} />
      <JanelaEdicaoPrato
        pratos={pratos}
        onChange={onChange}
        aberto={aberto}
        fechar={() => {
          abrir(null);
        }}
      />
    </fieldset>
  );
}
function JanelaEdicaoPrato({
  pratos,
  onChange,
  aberto,
  fechar,
}: Readonly<
  Pick<Props, 'pratos' | 'onChange'> & { aberto: string | null; fechar: () => void }
>): React.JSX.Element {
  return (
    <>
      {pratos
        .filter((p) => p.id === aberto)
        .map((prato) => (
          <JanelaDetalhes
            key={prato.id}
            titulo={`Editar ${prato.nome || 'novo prato'}`}
            aoFechar={() => {
              fechar();
            }}
          >
            <EditorPrato
              prato={prato}
              indice={pratos.findIndex((p) => p.id === prato.id)}
              alterar={(novo) => {
                onChange(pratos.map((p) => (p.id === prato.id ? novo : p)));
              }}
              remover={() => {
                onChange(pratos.filter((p) => p.id !== prato.id));
                fechar();
              }}
            />
            <p className="mt-4 text-xs text-muted-foreground">
              Feche para continuar. As alterações entram no WhatsApp após publicar o cardápio.
            </p>
          </JanelaDetalhes>
        ))}
    </>
  );
}
function SlotsPratos({
  pratos,
  onChange,
  ocupado,
  abrir,
}: Props & Readonly<{ abrir: (id: string) => void }>): React.JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3" aria-label="Slots do cardápio">
      {pratos
        .map((prato, indice) => ({ prato, indice }))
        .sort((a, b) => Number(b.prato.publicado) - Number(a.prato.publicado))
        .map(({ prato, indice }) => (
          <CartaoPrato
            key={prato.id}
            prato={prato}
            indice={indice}
            ocupado={ocupado}
            abrir={() => {
              abrir(prato.id);
            }}
            alterar={(novo) => {
              onChange(pratos.map((p) => (p.id === prato.id ? novo : p)));
            }}
          />
        ))}
    </div>
  );
}
function CartaoPrato({
  prato,
  indice,
  ocupado,
  abrir,
  alterar,
}: Readonly<{
  prato: PratoCardapio;
  indice: number;
  ocupado: boolean;
  abrir: () => void;
  alterar: (prato: PratoCardapio) => void;
}>): React.JSX.Element {
  return (
    <article
      className="slot-cardapio"
      data-ativo={prato.publicado}
      aria-label={`Slot ${String(indice + 1)}`}
    >
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          disabled={ocupado}
          checked={prato.publicado}
          onChange={(e) => {
            alterar({ ...prato, publicado: e.target.checked });
          }}
        />
        Publicar prato {indice + 1}
      </label>
      <button
        type="button"
        className="mt-2 w-full text-left"
        disabled={ocupado}
        onClick={abrir}
        aria-label={`Editar prato ${String(indice + 1)}: ${prato.nome || 'Novo prato'}`}
      >
        <span className="block text-xs text-muted-foreground">
          Slot {String(indice + 1).padStart(2, '0')} ·{' '}
          {prato.publicado ? 'Ativo no cardápio' : 'Fora do cardápio'}
        </span>
        <span className="mt-1 block font-semibold">{prato.nome || 'Novo prato'}</span>
        <span className="mt-2 block text-xs text-muted-foreground">
          Editar prato e acompanhamentos →
        </span>
      </button>
    </article>
  );
}
type PropsPrato = Readonly<{
  prato: PratoCardapio;
  indice: number;
  alterar: (p: PratoCardapio) => void;
  remover: () => void;
}>;
function EditorPrato(props: PropsPrato): React.JSX.Element {
  const { prato, indice, alterar } = props;
  return (
    <article
      className="overflow-hidden rounded-2xl border bg-card shadow-sm"
      aria-label={`Detalhes do prato ${String(indice + 1)}`}
    >
      <CabecalhoPrato {...props} />
      <div className="grid gap-4 p-4 lg:grid-cols-2">
        <label className="campo-formulario">
          Nome do prato {indice + 1}
          <input
            className="entrada-formulario"
            maxLength={80}
            value={prato.nome}
            placeholder="Ex.: Bisteca suína"
            onChange={(e) => {
              alterar({ ...prato, nome: e.target.value });
            }}
          />
        </label>
        <ListaOpcoes
          titulo={`Acompanhamentos fixos do prato ${String(indice + 1)}`}
          valor={prato.acompanhamentos}
          alterar={(acompanhamentos) => {
            alterar({ ...prato, acompanhamentos });
          }}
        />
        <GuarnicaoPrato {...props} />
        <div className="rounded-xl border bg-muted/30 p-3">
          <p className="mb-2 text-sm font-medium">Salada incluída · escolha uma opção</p>
          <EditorAlternativasPrato
            titulo={`Opções de salada do prato ${String(indice + 1)}`}
            valor={prato.opcoesSalada}
            alterar={(opcoesSalada) => {
              alterar({ ...prato, opcoesSalada });
            }}
          />
        </div>
      </div>
    </article>
  );
}
function CabecalhoPrato({ prato, indice, alterar, remover }: PropsPrato): React.JSX.Element {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/40 px-4 py-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Slot {String(indice + 1).padStart(2, '0')}
        </p>
        <h3 className="mt-1 font-semibold">{prato.nome || 'Novo prato'}</h3>
      </div>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={prato.publicado}
            onChange={(e) => {
              alterar({ ...prato, publicado: e.target.checked });
            }}
          />
          Ativo neste cardápio
        </label>
        <button type="button" className="text-sm text-destructive" onClick={remover}>
          Remover prato {indice + 1}
        </button>
      </div>
    </header>
  );
}
function GuarnicaoPrato({ prato, indice, alterar }: PropsPrato): React.JSX.Element {
  return (
    <div className="rounded-xl border bg-muted/30 p-3">
      <label className="mb-2 flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={prato.incluiGuarnicao}
          onChange={(e) => {
            alterar({ ...prato, incluiGuarnicao: e.target.checked });
          }}
        />
        Inclui guarnição no prato {indice + 1}
      </label>
      <p className="mb-2 text-xs text-muted-foreground">
        Fritas, aipim, purê ou pirão: escolha os nomes de hoje. Desmarcado, o prato não oferece esse
        extra.
      </p>
      <EditorAlternativasPrato
        titulo={`Opções de guarnição do prato ${String(indice + 1)}`}
        valor={prato.opcoesGuarnicao}
        alterar={(opcoesGuarnicao) => {
          alterar({ ...prato, opcoesGuarnicao });
        }}
      />
    </div>
  );
}
function ListaOpcoes({
  titulo,
  valor,
  alterar,
}: Readonly<{
  titulo: string;
  valor: readonly string[];
  alterar: (v: readonly string[]) => void;
}>): React.JSX.Element {
  const [texto, definirTexto] = useState(valor.join('\n'));
  return (
    <label className="campo-formulario">
      {titulo}
      <span className="text-xs text-muted-foreground">
        Uma opção por linha. Ex.: Verde, Mista e Vinagrete devem ficar em três linhas se forem
        alternativas.
      </span>
      <textarea
        aria-label={titulo}
        className="entrada-formulario min-h-24"
        maxLength={800}
        value={
          JSON.stringify(normalizarLista(texto)) === JSON.stringify(valor)
            ? texto
            : valor.join('\n')
        }
        onChange={(e) => {
          definirTexto(e.target.value);
          alterar(normalizarLista(e.target.value));
        }}
      />
    </label>
  );
}
function normalizarLista(texto: string): readonly string[] {
  return texto
    .split(/\r?\n/)
    .map((v) => v.trim())
    .filter(Boolean);
}
