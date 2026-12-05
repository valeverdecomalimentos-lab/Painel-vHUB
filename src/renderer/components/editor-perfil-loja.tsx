import { useState } from 'react';
import { validarPerfilLoja, type EstadoPerfilLoja, type PerfilLoja } from '@contracts/perfil-loja';
import { PrevisualizacaoIdentidade } from './previsualizacao-identidade';
import { SeletorImpressora } from './seletor-impressora';

type Props = Readonly<{
  inicial: EstadoPerfilLoja;
  onSalvo: (estado: EstadoPerfilLoja) => void;
  aba: 'perfil' | 'aparencia';
}>;

export function EditorPerfilLoja({ inicial, onSalvo, aba }: Props): React.JSX.Element {
  const editor = useEditorPerfil(inicial, onSalvo);
  return (
    <section
      className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6"
      aria-label="Editor da identidade da loja"
    >
      <div hidden={aba !== 'perfil'}>
        <p className="text-sm font-medium text-primary">Identidade e contato</p>
        <h2 className="mt-2 text-xl font-semibold">Perfil da loja</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Informações reutilizadas no painel e na impressão. A logo da loja não substitui os
          créditos vHUB.
        </p>
        <fieldset disabled={editor.ocupado} className="mt-6">
          <EditorLogo editor={editor} />
          <CamposPerfil perfil={editor.perfil} atualizar={editor.atualizar} />
          <SeletorImpressora
            nome={editor.perfil.impressoraNome}
            aoAlterar={(impressoraNome) => {
              editor.atualizar({
                impressoraNome,
                ...(impressoraNome === null ? { impressaoAutomaticaPedidos: false } : {}),
              });
            }}
          />
          <PoliticaImpressaoAutomatica editor={editor} />
        </fieldset>
      </div>
      <div hidden={aba !== 'aparencia'}>
        <fieldset disabled={editor.ocupado}>
          <PrevisualizacaoIdentidade
            nomeLoja={editor.perfil.nomeLoja}
            nomeLojaExibido={editor.perfil.nomeLoja || 'vHUB'}
            paletaDestaque={editor.perfil.paleta}
            onChangeNomeLoja={(nomeLoja) => {
              editor.atualizar({ nomeLoja });
            }}
            onChangePaletaDestaque={(paleta) => {
              editor.atualizar({ paleta });
            }}
          />
        </fieldset>
      </div>
      <AcoesPerfil editor={editor} />
    </section>
  );
}

function PoliticaImpressaoAutomatica({ editor }: Readonly<{ editor: Editor }>): React.JSX.Element {
  return (
    <label className="mt-4 flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        checked={editor.perfil.impressaoAutomaticaPedidos === true}
        disabled={editor.perfil.impressoraNome === null}
        onChange={(evento) => {
          editor.atualizar({ impressaoAutomaticaPedidos: evento.target.checked });
        }}
      />
      <span>
        Imprimir automaticamente novos pedidos completos
        <span className="mt-1 block text-muted-foreground">
          Exige impressora salva. Pedidos com observações, correções ou dados pendentes continuam
          para conferência. Não imprime pedidos antigos nem repete tentativas.
        </span>
      </span>
    </label>
  );
}
function AcoesPerfil({ editor }: Readonly<{ editor: Editor }>): React.JSX.Element {
  return (
    <div className="mt-6 border-t pt-4">
      {editor.erro ? (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {editor.erro}
        </p>
      ) : null}
      <button
        className="botao-primario"
        disabled={editor.ocupado || !!editor.erro}
        onClick={() => {
          void editor.salvar();
        }}
        type="button"
      >
        Salvar perfil e aparência
      </button>
      <p className="mt-2 text-xs text-muted-foreground">
        Salve para aplicar. Alterar o perfil não liga o bot nem envia mensagens.
      </p>
      {editor.mensagem ? (
        <p role="status" className="mt-3 text-sm">
          {editor.mensagem}
        </p>
      ) : null}
    </div>
  );
}

function CamposPerfil({
  perfil,
  atualizar,
}: Readonly<{
  perfil: PerfilLoja;
  atualizar: (campos: Partial<PerfilLoja>) => void;
}>): React.JSX.Element {
  const campos = [
    ['nomeLoja', 'Nome da loja', 80],
    ['documento', 'CNPJ ou documento', 30],
    ['telefone', 'Telefone da loja', 32],
    ['whatsapp', 'WhatsApp da loja', 32],
    ['email', 'E-mail da loja', 120],
    ['endereco', 'Endereço da loja', 240],
    ['horario', 'Horário de atendimento', 240],
    ['mensagemRodape', 'Mensagem no rodapé impresso', 240],
  ] as const;
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      {campos.map(([campo, rotulo, limite]) => (
        <label className="campo-formulario" key={campo}>
          {rotulo}
          <input
            className="entrada-formulario"
            maxLength={limite}
            value={perfil[campo]}
            onChange={(e) => {
              atualizar({ [campo]: e.target.value });
            }}
          />
        </label>
      ))}
      <label className="campo-formulario">
        Papel para impressão
        <select
          className="entrada-formulario"
          value={perfil.formatoImpressao}
          onChange={(e) => {
            atualizar({ formatoImpressao: e.target.value === 'a4' ? 'a4' : '80mm' });
          }}
        >
          <option value="80mm">Bobina de 80 mm</option>
          <option value="a4">Folha A4</option>
        </select>
      </label>
    </div>
  );
}

type Editor = ReturnType<typeof useEditorPerfil>;
function EditorLogo({ editor }: Readonly<{ editor: Editor }>): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-5 rounded-xl bg-muted/50 p-4">
      <div className="flex size-24 items-center justify-center rounded-xl border bg-white p-2">
        {editor.preview ? (
          <img
            src={editor.preview}
            alt="Prévia da logo da loja"
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span className="text-sm text-muted-foreground">Sua logo</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">Logo da loja</p>
        <p className="mt-1 text-xs text-muted-foreground">
          PNG, JPEG ou WebP, até 4 MB. A imagem é armazenada neste computador.
        </p>
        {editor.perfil.logo && !editor.preview ? (
          <p className="mt-2 text-sm" role="alert">
            Logo indisponível. Importe novamente ou remova a referência.
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            className="botao-secundario"
            onClick={() => {
              void editor.importar();
            }}
            type="button"
          >
            Importar logo
          </button>
          <button
            className="botao-secundario"
            disabled={!editor.perfil.logo}
            onClick={editor.removerLogo}
            type="button"
          >
            Remover logo
          </button>
        </div>
      </div>
    </div>
  );
}

function useEditorPerfil(inicial: EstadoPerfilLoja, onSalvo: Props['onSalvo']) {
  const [perfil, setPerfil] = useState(inicial.perfil);
  const [preview, setPreview] = useState(inicial.logoPreviewDataUrl);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const atualizar = (campos: Partial<PerfilLoja>): void => {
    setPerfil((p) => ({ ...p, ...campos }));
  };
  const operar = async (acao: () => Promise<void>): Promise<void> => {
    setOcupado(true);
    setMensagem(null);
    try {
      await acao();
    } catch {
      setMensagem('Não foi possível concluir. Tente novamente.');
    } finally {
      setOcupado(false);
    }
  };
  return {
    perfil,
    preview,
    ocupado,
    mensagem,
    atualizar,
    erro: erroPerfil(perfil),
    removerLogo: () => {
      atualizar({ logo: null });
      setPreview(null);
    },
    importar: () =>
      operar(async () => {
        const r = await window.painel.loja.importarLogo();
        if (!r.ok) setMensagem(r.erro.mensagem);
        else if (r.valor) {
          atualizar({ logo: { arquivoId: r.valor.arquivoId, nomeArquivo: r.valor.nomeArquivo } });
          setPreview(r.valor.previewDataUrl);
        }
      }),
    salvar: () =>
      operar(async () => {
        const r = await window.painel.loja.salvarPerfil(validarPerfilLoja(perfil));
        if (!r.ok) {
          setMensagem(r.erro.mensagem);
          return;
        }
        setPerfil(r.valor.perfil);
        setPreview(r.valor.logoPreviewDataUrl);
        onSalvo(r.valor);
        setMensagem('Perfil e aparência salvos nesta loja.');
      }),
  };
}
function erroPerfil(perfil: PerfilLoja): string | null {
  try {
    validarPerfilLoja(perfil);
    return null;
  } catch (erro) {
    return erro instanceof Error ? erro.message : 'Revise o perfil.';
  }
}
