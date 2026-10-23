import { useEffect, useState } from 'react';
import type { ConversaSuspensaAtendimento } from '@contracts/controle-conversas-atendimento';
import { rotuloContatoAtendimento } from '@contracts/identidade-contato-atendimento';

function useControleConversas() {
  const [conversas, definirConversas] = useState<readonly ConversaSuspensaAtendimento[]>([]);
  const [selecionada, selecionar] = useState<ConversaSuspensaAtendimento | null>(null);
  const [acao, definirAcao] = useState<'retomar' | 'assumir'>('retomar');
  const [ocupado, definirOcupado] = useState(true);
  const [mensagem, definirMensagem] = useState<string | null>(null);
  const [consultada, definirConsultada] = useState(false);
  useEffect(() => {
    let ativo = true;
    void window.painel.atendimento
      .conversasSuspensas()
      .then((r) => {
        if (!ativo) return;
        if (r.ok) {
          definirConversas(r.valor);
          definirConsultada(true);
        } else definirMensagem(r.erro.mensagem);
      })
      .catch(() => {
        if (ativo) definirMensagem('Não foi possível consultar as conversas suspensas.');
      })
      .finally(() => {
        if (ativo) definirOcupado(false);
      });
    return () => {
      ativo = false;
    };
  }, []);
  return {
    conversas,
    definirConversas,
    selecionada,
    selecionar,
    acao,
    definirAcao,
    ocupado,
    definirOcupado,
    mensagem,
    definirMensagem,
    consultada,
    definirConsultada,
  };
}

type EditorConversas = ReturnType<typeof useControleConversas>;

async function carregar(editor: EditorConversas): Promise<void> {
  editor.definirOcupado(true);
  try {
    const r = await window.painel.atendimento.conversasSuspensas();
    if (r.ok) {
      editor.definirConversas(r.valor);
      editor.definirConsultada(true);
    } else editor.definirMensagem(r.erro.mensagem);
  } catch {
    editor.definirMensagem('Não foi possível consultar as conversas suspensas.');
  } finally {
    editor.definirOcupado(false);
  }
}

async function retomar(editor: EditorConversas): Promise<void> {
  if (!editor.selecionada) return;
  editor.definirOcupado(true);
  try {
    const entrada = {
      contatoId: editor.selecionada.contatoId,
      ultimaInteracaoEmMs: editor.selecionada.ultimaInteracaoEmMs,
      confirmado: true as const,
    };
    const r =
      editor.acao === 'assumir'
        ? await window.painel.atendimento.assumirAtendimento(entrada)
        : await window.painel.atendimento.retomarBot(entrada);
    editor.definirMensagem(
      r.ok
        ? editor.acao === 'assumir'
          ? 'Atendimento assumido. A ajuda de espera e a IA foram pausadas para este contato. O cliente ainda pode usar MENU.'
          : 'Bot retomado. A próxima mensagem do cliente receberá saudação e menu. Nenhuma mensagem foi enviada agora.'
        : r.erro.mensagem,
    );
    editor.selecionar(null);
    await carregar(editor);
  } catch {
    editor.definirMensagem(
      'Não foi possível confirmar a retomada. Atualize a lista antes de repetir.',
    );
  } finally {
    editor.definirOcupado(false);
  }
}

export function ControleConversasAtendimento(): React.JSX.Element {
  const editor = useControleConversas();
  return (
    <section className="rounded-lg border border-border p-4" aria-label="Conversas suspensas">
      <h2 className="text-lg font-semibold">Conversas aguardando atendimento humano</h2>
      <p className="mt-2 text-sm">
        Assuma a conversa antes de atender para pausar a ajuda automática. O cliente pode enviar
        MENU para reiniciar as etapas sem apagar pedidos confirmados. A IA habilitada oferece uma
        ajuda após cinco minutos de espera; responder diretamente pelo celular não marca a conversa
        como assumida.
      </p>
      <button
        className="mt-3 rounded border px-3 py-2"
        disabled={editor.ocupado}
        onClick={() => {
          editor.selecionar(null);
          void carregar(editor);
        }}
        type="button"
      >
        Atualizar conversas
      </button>
      <ListaConversas editor={editor} />
      <ConfirmacaoRetomada editor={editor} />
      {editor.mensagem === null ? null : (
        <p className="mt-3 text-sm" role="status">
          {editor.mensagem}
        </p>
      )}
    </section>
  );
}

function ListaConversas({ editor }: Readonly<{ editor: EditorConversas }>): React.JSX.Element {
  return (
    <>
      {editor.ocupado ? (
        <p className="mt-3 text-sm">Consultando estado...</p>
      ) : !editor.consultada ? (
        <p className="mt-3 text-sm">Lista indisponível. Atualize para consultar as conversas.</p>
      ) : editor.conversas.length === 0 ? (
        <p className="mt-3 text-sm">Nenhuma conversa suspensa.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {editor.conversas.map((c) => (
            <li key={c.contatoId} className="rounded border p-3 text-sm">
              <p>
                {descreverContato(c)} ·{' '}
                {c.estado === 'humana' ? 'Atendimento humano' : 'Aguardando atendente'}
              </p>
              {c.identidade?.nome && c.identidade.telefone ? (
                <p>WhatsApp: {c.identidade.telefone}</p>
              ) : null}
              <p>
                Última entrada:{' '}
                {new Intl.DateTimeFormat('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(c.ultimaEntradaEmMs))}
              </p>
              <button
                className="mt-2 rounded border px-3 py-2"
                onClick={() => {
                  editor.definirAcao('retomar');
                  editor.selecionar(c);
                }}
                type="button"
              >
                Retomar bot
              </button>
              {c.estado === 'aguardando_humano' ? (
                <button
                  className="ml-3 rounded border px-3 py-2"
                  type="button"
                  disabled={editor.ocupado}
                  onClick={() => {
                    editor.definirAcao('assumir');
                    editor.selecionar(c);
                  }}
                >
                  Assumir atendimento
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ConfirmacaoRetomada({
  editor,
}: Readonly<{ editor: EditorConversas }>): React.JSX.Element | null {
  const { selecionada } = editor;
  return selecionada === null ? null : (
    <div
      className="mt-3 rounded border p-3"
      role="group"
      aria-label={editor.acao === 'assumir' ? 'Confirmar atendimento' : 'Confirmar retomada'}
    >
      <p>
        {editor.acao === 'assumir'
          ? `Assumir somente ${descreverContato(selecionada)}? A ajuda de espera e a IA serão pausadas; MENU continua disponível ao cliente.`
          : `Retomar somente ${descreverContato(selecionada)}? O bot voltará na próxima mensagem do cliente, sem confirmar pedidos nem reenviar mensagens antigas.`}
      </p>
      <button
        className="mt-2 rounded border px-3 py-2"
        disabled={editor.ocupado}
        onClick={() => {
          void retomar(editor);
        }}
        type="button"
      >
        {editor.acao === 'assumir' ? 'Confirmar atendimento humano' : 'Confirmar retomada do bot'}
      </button>
      <button
        className="ml-3 rounded border px-3 py-2"
        disabled={editor.ocupado}
        onClick={() => {
          editor.selecionar(null);
        }}
        type="button"
      >
        Cancelar
      </button>
    </div>
  );
}

function descreverContato(conversa: ConversaSuspensaAtendimento): string {
  return rotuloContatoAtendimento(conversa.contatoId, conversa.identidade);
}
