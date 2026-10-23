import { useState } from 'react';
import type { EntradaPreparacaoCampanha, ResumoCampanha } from '@contracts/campanhas';
export function useFormularioCampanha() {
  const [formulario, setFormulario] = useState<EntradaPreparacaoCampanha>({
    titulo: '',
    mensagem: '',
    clienteIds: [],
    intervaloSegundos: 10,
    telefoneTeste: '',
  });
  const [previa, setPrevia] = useState<ResumoCampanha | null>(null);
  const [imagem, setImagem] = useState<string | null>(null);
  const [erroImagem, setErroImagem] = useState<string | null>(null);
  const alterar = (mudanca: Partial<EntradaPreparacaoCampanha>) => {
    setFormulario((f) => ({ ...f, ...mudanca }));
    setPrevia(null);
  };
  function removerImagem() {
    const { arquivoId: _arquivo, ...semImagem } = formulario;
    setFormulario(semImagem);
    setImagem(null);
    setPrevia(null);
  }
  return {
    formulario,
    previa,
    setPrevia,
    imagem,
    erroImagem,
    alterar,
    removerImagem,
    importar: () => importarImagem(alterar, setImagem, setErroImagem),
  };
}
type Editor = ReturnType<typeof useFormularioCampanha>;
export function EditorCampanha({
  editor,
  ocupado,
}: Readonly<{ editor: Editor; ocupado: boolean }>): React.JSX.Element {
  return (
    <fieldset disabled={ocupado} className="bloco-perfil space-y-3">
      <legend className="font-semibold">1. Mensagem da divulgação</legend>
      <CamposMensagem editor={editor} />
      <CamposEnvio editor={editor} />
      <ImagemDivulgacao editor={editor} />
    </fieldset>
  );
}
function CamposMensagem({ editor: e }: Readonly<{ editor: Editor }>): React.JSX.Element {
  return (
    <>
      <CampoTexto
        titulo="Nome da campanha"
        valor={e.formulario.titulo}
        limite={80}
        alterar={(v) => {
          e.alterar({ titulo: v });
        }}
      />
      <label className="block text-sm">
        Mensagem
        <textarea
          className="mt-1 min-h-40 w-full rounded-md border bg-background p-2"
          maxLength={900}
          value={e.formulario.mensagem}
          onChange={(evento) => {
            e.alterar({ mensagem: evento.target.value });
          }}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Use {'{{primeiro_nome}}'}, {'{{nome}}'} e {'{{loja}}'} para personalizar. Exemplo: Olá,{' '}
        {'{{primeiro_nome}}'}! Chegaram novidades para o fim de semana. Quer conferir? A opção de
        saída será incluída automaticamente.
      </p>
    </>
  );
}
function CamposEnvio({ editor: e }: Readonly<{ editor: Editor }>): React.JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <CampoTexto
        titulo="Seu celular para teste"
        valor={e.formulario.telefoneTeste}
        limite={30}
        alterar={(v) => {
          e.alterar({ telefoneTeste: v });
        }}
      />
      <label className="block text-sm">
        Intervalo entre clientes (segundos)
        <input
          className="mt-1 w-full rounded-md border bg-background p-2"
          type="number"
          min={0.1}
          max={120}
          step={0.1}
          value={e.formulario.intervaloSegundos}
          onChange={(evento) => {
            e.alterar({ intervaloSegundos: Number(evento.target.value) });
          }}
        />
      </label>
    </div>
  );
}
function ImagemDivulgacao({ editor: e }: Readonly<{ editor: Editor }>): React.JSX.Element {
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="botao-secundario"
        onClick={() => {
          void e.importar();
        }}
      >
        Escolher imagem da divulgação
      </button>
      {e.imagem ? (
        <>
          <img
            className="max-h-56 rounded-lg object-contain"
            src={e.imagem}
            alt="Imagem da divulgação"
          />
          <button type="button" className="botao-secundario" onClick={e.removerImagem}>
            Remover imagem
          </button>
        </>
      ) : null}
    </div>
  );
}
function CampoTexto({
  titulo,
  valor,
  limite,
  alterar,
}: Readonly<{
  titulo: string;
  valor: string;
  limite: number;
  alterar: (valor: string) => void;
}>): React.JSX.Element {
  return (
    <label className="block text-sm">
      {titulo}
      <input
        className="mt-1 w-full rounded-md border bg-background p-2"
        maxLength={limite}
        value={valor}
        onChange={(e) => {
          alterar(e.target.value);
        }}
      />
    </label>
  );
}
async function importarImagem(
  alterar: (v: Partial<EntradaPreparacaoCampanha>) => void,
  imagem: (v: string) => void,
  erro: (v: string | null) => void,
): Promise<void> {
  erro(null);
  try {
    const r = await window.painel.atendimento.importarImagemCardapio();
    if (!r.ok) {
      erro(r.erro.mensagem);
      return;
    }
    if (r.valor) {
      alterar({ arquivoId: r.valor.arquivoId });
      imagem(r.valor.previewDataUrl);
    }
  } catch {
    erro('Não foi possível importar a imagem da divulgação.');
  }
}
