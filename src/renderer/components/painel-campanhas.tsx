import { EditorCampanha, useFormularioCampanha } from './formulario-campanha';
import { PublicoDaCampanha } from './publico-campanha';
import { HistoricoCampanhas, RevisaoCampanha } from './revisao-campanha';
import { useCampanhas } from './use-campanhas';
type Dados = ReturnType<typeof useCampanhas>;
type Editor = ReturnType<typeof useFormularioCampanha>;
export function PainelCampanhas(): React.JSX.Element {
  const dados = useCampanhas();
  const editor = useFormularioCampanha();
  return (
    <section className="w-full max-w-6xl space-y-5">
      <CabecalhoCampanhas dados={dados} />
      {dados.erro || editor.erroImagem ? (
        <p role="alert" className="text-sm text-destructive">
          {dados.erro ?? editor.erroImagem}
        </p>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-2">
        <PreparacaoCampanha dados={dados} editor={editor} />
        <ResultadosCampanha dados={dados} editor={editor} />
      </div>
    </section>
  );
}
function CabecalhoCampanhas({ dados }: Readonly<{ dados: Dados }>): React.JSX.Element {
  return (
    <div className="cabecalho-operacional space-y-2">
      <h2 className="text-xl font-semibold">Divulgações para seus clientes</h2>
      <p className="text-sm text-muted-foreground">
        Escreva, selecione os clientes, confira um teste no seu celular e libere a campanha.
      </p>
      <p className="text-xs">
        {dados.painel?.fonte ?? 'Consultando a fonte...'} ·{' '}
        {dados.painel?.whatsappPronto ? 'WhatsApp conectado' : 'Conecte o WhatsApp em Atendimento'}
      </p>
      {dados.painel && !dados.painel.fonteVigente ? (
        <p role="status" className="rounded-lg border p-3 text-sm">
          Atualize a fonte Consumer para liberar a preparação da campanha.
        </p>
      ) : null}
    </div>
  );
}
function PreparacaoCampanha({
  dados,
  editor,
}: Readonly<{ dados: Dados; editor: Editor }>): React.JSX.Element {
  return (
    <div className="space-y-5">
      <EditorCampanha editor={editor} ocupado={dados.ocupado} />
      <fieldset disabled={dados.ocupado}>
        <PublicoDaCampanha
          contatos={dados.painel?.destinatarios ?? []}
          selecionados={editor.formulario.clienteIds}
          alterar={(ids) => {
            editor.alterar({ clienteIds: ids });
          }}
        />
      </fieldset>
      <button
        type="button"
        className="botao-primario"
        disabled={
          dados.ocupado || !dados.painel?.fonteVigente || !editor.formulario.clienteIds.length
        }
        onClick={() => {
          void dados.executar(
            () => window.painel.campanhas.preparar(editor.formulario),
            editor.setPrevia,
          );
        }}
      >
        Preparar prévia para {editor.formulario.clienteIds.length} clientes
      </button>
    </div>
  );
}
function ResultadosCampanha({
  dados,
  editor,
}: Readonly<{ dados: Dados; editor: Editor }>): React.JSX.Element {
  const atual = dados.painel?.campanhas.find((c) => c.id === editor.previa?.id) ?? editor.previa;
  return (
    <div className="space-y-5">
      {atual ? (
        <RevisaoCampanha
          key={atual.id}
          campanha={atual}
          operador={dados.painel?.operadorAtual ?? 'Operador local'}
          ocupado={dados.ocupado}
          testar={() => {
            void dados.executar(
              () => window.painel.campanhas.testar({ id: atual.id, versao: atual.versao }),
              editor.setPrevia,
            );
          }}
          comandar={(acao) => {
            void dados.executar(
              () =>
                window.painel.campanhas.comandar({
                  id: atual.id,
                  versao: atual.versao,
                  acao,
                  confirmado: true,
                }),
              editor.setPrevia,
            );
          }}
        />
      ) : (
        <p className="bloco-perfil text-sm text-muted-foreground">
          A prévia personalizada aparece aqui antes de qualquer envio.
        </p>
      )}
      <HistoricoCampanhas
        revisar={editor.setPrevia}
        campanhas={dados.painel?.campanhas ?? []}
        ocupado={dados.ocupado}
        comandar={(c, acao) => {
          void dados.executar(() =>
            window.painel.campanhas.comandar({
              id: c.id,
              versao: c.versao,
              acao,
              confirmado: true,
            }),
          );
        }}
      />
    </div>
  );
}
