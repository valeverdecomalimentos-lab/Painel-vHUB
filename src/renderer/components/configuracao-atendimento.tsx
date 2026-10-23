import { useEffect, useState } from 'react';
import type {
  ImagemCardapioImportada,
  ImagemCardapio,
  EntradaConfiguracaoAtendimento,
  EstadoConfiguracaoAtendimento,
} from '@contracts/configuracao-atendimento';
import { EditorMenuAtendimento } from './editor-menu-atendimento';
import { EditorPublicacaoCardapio, EditorContinuacaoPedido } from './editor-publicacao-cardapio';
import type { PublicacaoCardapio } from '@contracts/configuracao-atendimento';
import { validarEntradaConfiguracaoAtendimento } from '@contracts/configuracao-atendimento';
import type { EstadoPerfilLoja } from '@contracts/perfil-loja';
import { EditorPratosCardapio } from './editor-pratos-cardapio';
import { EditorImagemCardapio } from './editor-imagem-cardapio';
import { PreviaCardapio } from './previa-cardapio';

type ConfiguracaoAtendimentoProps = Readonly<{
  erroCarregamento?: string | null;
  nomeLoja: string;
  onChangeNomeLoja: (nome: string) => void;
  area?: 'completo' | 'menu' | 'cardapio';
  loja?: EstadoPerfilLoja;
  onSalvo?: (nome: string) => void;
}>;

export function ConfiguracaoAtendimento({
  erroCarregamento = null,
  nomeLoja: nomeSalvo,
  onChangeNomeLoja,
  area = 'completo',
  loja,
  onSalvo,
}: ConfiguracaoAtendimentoProps): React.JSX.Element {
  const [nomeLoja, definirNomeLoja] = useState(nomeSalvo);
  const operacao = useConfiguracaoAtendimento(nomeLoja, (nome) => {
    onChangeNomeLoja(nome);
    onSalvo?.(nome);
  });
  const mensagem = operacao.mensagem ?? erroCarregamento;

  return (
    <div
      className={
        area === 'cardapio'
          ? 'grid w-full min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]'
          : 'w-full'
      }
    >
      <section
        aria-labelledby="configuracao-atendimento"
        className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"
      >
        <p className="text-sm font-medium text-primary">Atendimento automático</p>
        <h2 className="mt-2 text-xl font-semibold tracking-tight" id="configuracao-atendimento">
          {area === 'cardapio' ? 'Catálogo do cardápio diário' : 'Menu e cardápio do atendimento'}
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {area === 'cardapio'
            ? 'Organize a oferta de hoje. Cada prato tem acompanhamentos fixos, guarnição opcional e salada incluída com escolhas editáveis.'
            : 'Este nome aparece na saudação enviada quando o cliente inicia uma conversa.'}
        </p>
        {area === 'cardapio' ? null : (
          <CamposMenu operacao={operacao} nomeLoja={nomeLoja} onChangeNomeLoja={definirNomeLoja} />
        )}
        {area === 'menu' ? null : <CamposPublicacao operacao={operacao} />}
        <AcoesEditor operacao={operacao} nomeLoja={nomeLoja} area={area} />
        {mensagem === null ? null : (
          <p className="mt-3 text-sm" role="status">
            {mensagem}
          </p>
        )}
      </section>
      {area !== 'cardapio' ? null : (
        <PreviaCardapio
          {...(loja ? { loja } : {})}
          publicacao={operacao.publicacao}
          texto={operacao.cardapioTexto}
        />
      )}
    </div>
  );
}

type OperacaoEditor = ReturnType<typeof useConfiguracaoAtendimento>;
function CamposMenu({
  operacao,
  nomeLoja,
  onChangeNomeLoja,
}: Readonly<{
  operacao: OperacaoEditor;
  nomeLoja: string;
  onChangeNomeLoja: (nome: string) => void;
}>): React.JSX.Element {
  return (
    <fieldset disabled={operacao.ocupado}>
      <label className="campo-formulario mt-4" htmlFor="nome-loja-atendimento">
        Nome operacional da loja
      </label>
      <input
        className="entrada-formulario"
        id="nome-loja-atendimento"
        maxLength={80}
        onChange={(e) => {
          onChangeNomeLoja(e.target.value);
        }}
        value={nomeLoja}
      />
      <EditorMenuAtendimento
        nomeLoja={nomeLoja}
        valor={operacao.personalizacao}
        onChange={operacao.setPersonalizacao}
      />
    </fieldset>
  );
}
function CamposPublicacao({ operacao }: Readonly<{ operacao: OperacaoEditor }>): React.JSX.Element {
  return (
    <>
      <EditorPublicacaoCardapio
        valor={operacao.publicacao}
        onChange={operacao.definirPublicacao}
        ocupado={operacao.ocupado}
      />
      <LegendaImagemCardapio operacao={operacao} />
      <EditorPratosCardapio
        pratos={operacao.publicacao.pratos ?? []}
        ocupado={operacao.ocupado}
        onChange={(pratos) => {
          operacao.definirPublicacao({ ...operacao.publicacao, pratos });
        }}
      />
      <label className="mt-4 flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={operacao.publicacao.somenteQuentinhas !== false}
          disabled={operacao.ocupado}
          onChange={(e) => {
            operacao.definirPublicacao({
              ...operacao.publicacao,
              somenteQuentinhas: e.target.checked,
            });
          }}
        />
        Pedidos de quentinha: tamanho único, entrega ou retirada e informação de troco.
      </label>
      <EditorContinuacaoPedido
        valor={operacao.publicacao}
        onChange={operacao.definirPublicacao}
        ocupado={operacao.ocupado}
      />
    </>
  );
}
function LegendaImagemCardapio({
  operacao,
}: Readonly<{ operacao: OperacaoEditor }>): React.JSX.Element {
  return (
    <>
      <label className="campo-formulario mt-5" htmlFor="cardapio-texto">
        Cardápio do dia
      </label>
      <textarea
        className="entrada-formulario min-h-28"
        id="cardapio-texto"
        maxLength={1024}
        disabled={operacao.ocupado}
        onChange={(e) => {
          operacao.setCardapioTexto(e.target.value);
        }}
        placeholder="Legenda e informações adicionais de hoje."
        value={operacao.cardapioTexto}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Os pratos publicados entram no texto do bot. O cliente escolhe pelo número ou nome do prato;
        a numeração considera somente os publicados, na ordem dos slots. Guarnição e salada são
        perguntadas em etapas separadas.
      </p>
      <EditorImagemCardapio
        imagem={operacao.imagem}
        ocupado={operacao.ocupado}
        importar={operacao.importarImagem}
        remover={operacao.removerImagem}
      />
    </>
  );
}
function AcoesEditor({
  operacao,
  nomeLoja,
  area,
}: Readonly<{ operacao: OperacaoEditor; nomeLoja: string; area: string }>): React.JSX.Element {
  return (
    <div className="mt-5 border-t pt-4">
      {operacao.erroValidacao ? (
        <p className="mb-3 text-sm text-destructive" role="alert">
          {operacao.erroValidacao}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button
          className="botao-primario"
          disabled={
            operacao.ocupado ||
            !nomeLoja.trim() ||
            (area === 'cardapio' && !operacao.publicacao.data) ||
            publicacaoIncompleta(operacao) ||
            !!operacao.erroValidacao
          }
          onClick={() => {
            void operacao.salvar();
          }}
          type="button"
        >
          {area === 'cardapio' ? 'Publicar cardápio do dia' : 'Salvar e habilitar menu'}
        </button>
        {area !== 'cardapio' ? null : (
          <button
            className="botao-secundario"
            disabled={operacao.ocupado}
            onClick={() => {
              void operacao.imprimir();
            }}
            type="button"
          >
            Imprimir cardápio salvo
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Alterações só passam a valer após salvar. A montagem completa já envia a notinha ao cliente;
        a equipe confere solicitações, valores e disponibilidade antes do preparo.
      </p>
    </div>
  );
}

function useConfiguracaoAtendimento(nomeLoja: string, onSalvo?: (nome: string) => void) {
  const [ocupado, setOcupado] = useState(false);
  const [carregada, setCarregada] = useState(false);
  const [personalizacao, setPersonalizacao] = useState<
    Pick<EntradaConfiguracaoAtendimento, 'saudacao' | 'rotulos'>
  >({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [cardapioTexto, setCardapioTexto] = useState('');
  const [publicacao, definirPublicacao] = useState<PublicacaoCardapio>({
    data: '',
    opcoesPedidos: '',
  });
  const imagemCardapio = useImagemCardapio(setMensagem, setOcupado);

  useEffect(() => {
    let ativa = true;
    void carregarAtendimento(
      () => ativa,
      (estado) => {
        setCardapioTexto(estado.cardapioTexto ?? '');
        definirPublicacao(estado.publicacaoCardapio ?? { data: '', opcoesPedidos: '' });
        setPersonalizacao({
          saudacao: estado.saudacao ?? '',
          rotulos: estado.rotulos ?? {},
        });
        const atual = estado.cardapioImagem;
        if (atual) imagemCardapio.definir({ ...atual, previewDataUrl: '' });
        setCarregada(true);
      },
      setMensagem,
    );
    return () => {
      ativa = false;
    };
  }, []);

  const entrada = {
    publicacaoCardapio: publicacao.data ? publicacao : null,
    ...personalizacao,
    cardapioImagem: imagemPersistida(imagemCardapio.imagem),
    cardapioTexto,
    nomeLoja,
  };

  return {
    publicacao,
    definirPublicacao,
    cardapioTexto,
    imagem: imagemCardapio.imagem,
    importarImagem: imagemCardapio.importar,
    mensagem,
    ocupado: ocupado || !carregada,
    personalizacao,
    setPersonalizacao,
    removerImagem: imagemCardapio.remover,
    erroValidacao: validarRascunho(entrada),
    imprimir: () => imprimirCardapio(setMensagem, setOcupado),
    salvar: () => salvarAtendimento(entrada, setMensagem, setOcupado, onSalvo),
    setCardapioTexto,
  };
}

async function carregarAtendimento(
  ativa: () => boolean,
  receber: (estado: EstadoConfiguracaoAtendimento) => void,
  definirMensagem: (mensagem: string) => void,
): Promise<void> {
  try {
    const resultado = await window.painel.atendimento.configuracao();
    if (!ativa()) return;
    if (resultado.ok) receber(resultado.valor);
    else definirMensagem(resultado.erro.mensagem);
  } catch {
    if (ativa())
      definirMensagem(
        'Não foi possível carregar o menu. Reabra esta página para tentar novamente.',
      );
  }
}

function imagemPersistida(imagem: ImagemCardapioImportada | null): ImagemCardapio | null {
  return imagem === null ? null : { arquivoId: imagem.arquivoId, nomeArquivo: imagem.nomeArquivo };
}
function publicacaoIncompleta(operacao: ReturnType<typeof useConfiguracaoAtendimento>): boolean {
  return (
    !operacao.publicacao.data &&
    (operacao.cardapioTexto.trim().length > 0 ||
      operacao.imagem !== null ||
      (operacao.publicacao.mensagemAposConfirmacao?.trim().length ?? 0) > 0 ||
      (operacao.publicacao.pratos?.length ?? 0) > 0)
  );
}

function validarRascunho(entrada: EntradaConfiguracaoAtendimento): string | null {
  try {
    validarEntradaConfiguracaoAtendimento(entrada);
    return null;
  } catch (erro) {
    return erro instanceof Error ? erro.message : 'Revise a publicação.';
  }
}
async function imprimirCardapio(
  definirMensagem: (v: string | null) => void,
  definirOcupado: (v: boolean) => void,
): Promise<void> {
  definirOcupado(true);
  try {
    const r = await window.painel.loja.imprimirCardapio();
    definirMensagem(
      r.ok
        ? r.valor.estado === 'cancelada'
          ? 'Impressão cancelada. Nenhum reenvio automático.'
          : 'Cardápio enviado à fila da impressora. Confira a saída no equipamento.'
        : r.erro.mensagem,
    );
  } catch {
    definirMensagem('Impressão não confirmada. Confira a fila antes de repetir.');
  } finally {
    definirOcupado(false);
  }
}

async function salvarAtendimento(
  entrada: EntradaConfiguracaoAtendimento,
  setMensagem: (mensagem: string | null) => void,
  setOcupado: (ocupado: boolean) => void,
  onSalvo?: (nome: string) => void,
): Promise<void> {
  setOcupado(true);
  setMensagem(null);
  try {
    const resultado = await window.painel.atendimento.salvarConfiguracao(entrada);
    if (resultado.ok) onSalvo?.(resultado.valor.nomeLoja ?? entrada.nomeLoja);
    setMensagem(
      resultado.ok ? 'Atendimento automático configurado para esta loja.' : resultado.erro.mensagem,
    );
  } catch {
    setMensagem('Não foi possível salvar a configuração do atendimento.');
  } finally {
    setOcupado(false);
  }
}

function useImagemCardapio(
  setMensagem: (mensagem: string | null) => void,
  setOcupado: (ocupado: boolean) => void,
) {
  const [imagem, definir] = useState<ImagemCardapioImportada | null>(null);
  async function importar(): Promise<void> {
    setOcupado(true);
    setMensagem(null);
    try {
      const resultado = await window.painel.atendimento.importarImagemCardapio();
      if (!resultado.ok) setMensagem(resultado.erro.mensagem);
      else if (resultado.valor !== null) definir(resultado.valor);
    } catch {
      setMensagem('Não foi possível importar a imagem do cardápio.');
    } finally {
      setOcupado(false);
    }
  }

  const remover = (): void => {
    definir(null);
  };
  return { definir, imagem, importar, remover };
}
