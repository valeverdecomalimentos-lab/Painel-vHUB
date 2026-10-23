import { useEffect, useState } from 'react';
import {
  configuracaoIaPedidoInicial,
  validarConfiguracaoIaPedido,
  type ConfiguracaoIaPedido,
} from '@contracts/ia-pedido';
import { SeletorModeloIa } from './seletor-modelo-ia';

export function ConfiguracaoIaPedidoEditor(): React.JSX.Element {
  const editor = useEditorIaPedido();
  return (
    <section
      className="rounded-xl border border-border bg-card p-6 shadow-sm"
      aria-labelledby="ia-pedidos-titulo"
    >
      <h2 className="text-xl font-semibold" id="ia-pedidos-titulo">
        IA no atendimento de pedidos
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Interpreta pedidos em linguagem livre e ajuda com dúvidas sobre o cardápio e os dados
        publicados da loja. Sem IA, o pedido continua por etapas e as informações conhecidas
        permanecem disponíveis. A equipe confere alterações, valores e disponibilidade.
      </p>
      <fieldset disabled={editor.ocupado || !editor.carregada} className="mt-5 grid gap-4">
        <CamposBasicosIa editor={editor} />
        {editor.config.provedor === 'local' ? <ConfiguracaoLocalIa editor={editor} /> : null}
        <LimitesIaPedido config={editor.config} alterar={editor.alterar} />
        <AcoesIaPedido editor={editor} />
      </fieldset>
      {editor.mensagem ? (
        <p role="status" className="mt-3 text-sm">
          {editor.mensagem}
        </p>
      ) : null}
    </section>
  );
}
function CamposBasicosIa({
  editor,
}: Readonly<{ editor: ReturnType<typeof useEditorIaPedido> }>): React.JSX.Element {
  return (
    <>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={editor.config.habilitada}
          onChange={(e) => {
            editor.alterar('habilitada', e.target.checked);
          }}
        />
        Usar IA nos pedidos
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="campo">
          Provedor
          <select
            aria-label="Provedor"
            className="entrada"
            value={editor.config.provedor}
            onChange={(e) => {
              const provedor =
                e.target.value === 'local'
                  ? 'local'
                  : e.target.value === 'openai'
                    ? 'openai'
                    : 'gemini';
              editor.alterar('provedor', provedor);
            }}
          >
            <option value="gemini">Gemini</option>
            <option value="openai">OpenAI</option>
            <option value="local">Local (Ollama / LM Studio compatível)</option>
          </select>
        </label>
        <SeletorModeloIa
          config={editor.config}
          alterarModelo={(modelo) => {
            editor.alterar('modelo', modelo);
          }}
        />
      </div>
      <ContextoLojaIa editor={editor} />
    </>
  );
}
function ContextoLojaIa({
  editor,
}: Readonly<{ editor: ReturnType<typeof useEditorIaPedido> }>): React.JSX.Element {
  return (
    <label className="campo">
      Orientação da IA para o atendimento
      <textarea
        aria-label="Orientação da IA para o atendimento"
        className="entrada"
        rows={4}
        maxLength={2000}
        value={editor.config.contextoLoja}
        onChange={(e) => {
          editor.alterar('contextoLoja', e.target.value);
        }}
        placeholder="Ex.: ofereça suco natural ou refrigerante após a escolha do prato; registre pedidos de hortifruti como observação. Não informe preço, disponibilidade ou prazo."
      />
      <span className="text-xs text-muted-foreground">
        Texto interno para orientar a IA quando ela estiver habilitada. Não é enviado diretamente ao
        cliente. Não inclua telefones, endereços, dados financeiros ou segredos; pratos e opções vêm
        do cardápio publicado.
      </span>
    </label>
  );
}
function ConfiguracaoLocalIa({
  editor,
}: Readonly<{ editor: ReturnType<typeof useEditorIaPedido> }>): React.JSX.Element {
  return (
    <div className="campo">
      <label htmlFor="ia-servidor-local">Servidor de IA local</label>
      <input
        id="ia-servidor-local"
        aria-describedby="ia-servidor-local-ajuda"
        className="entrada"
        value={editor.config.endpointLocal ?? 'http://127.0.0.1:11434/v1'}
        maxLength={160}
        onChange={(e) => {
          editor.alterar('endpointLocal', e.target.value);
        }}
      />
      <span id="ia-servidor-local-ajuda" className="text-xs text-muted-foreground">
        Somente servidor neste computador. Ollama: http://127.0.0.1:11434/v1; LM Studio:
        http://127.0.0.1:1234/v1. Não usa a chave Gemini nem muda automaticamente para a nuvem.
        Inicie o servidor com modelo baixado, sem encaminhamento cloud.
      </span>
    </div>
  );
}
function AcoesIaPedido({
  editor,
}: Readonly<{ editor: ReturnType<typeof useEditorIaPedido> }>): React.JSX.Element {
  return (
    <>
      <p className="text-xs text-muted-foreground">
        A IA interpreta refeições, ajuda com dúvidas e organiza listas de hortifruti quando os
        termos constam no catálogo vigente. A lista aparece uma única vez; sem organização validada,
        vale o texto original. Só os dados públicos da loja e o contexto mínimo do pedido vão ao
        provedor. Telefone, endereço de entrega, financeiro e histórico Consumer não vão para a IA.
        Chaves usam o cofre acima. O teste usa dados sintéticos, pode consumir créditos e não envia
        WhatsApp.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className="botao-primario"
          onClick={() => {
            void editor.salvar();
          }}
          type="button"
        >
          Salvar configuração do atendimento IA
        </button>
        <button
          className="botao-secundario"
          disabled={editor.alterada || !editor.config.modelo}
          onClick={() => {
            void editor.testar();
          }}
          type="button"
        >
          Testar IA com pedido sintético
        </button>
      </div>
      {editor.alterada ? (
        <p className="text-sm">
          Salve as alterações antes de testar; o teste usa a configuração salva.
        </p>
      ) : null}
    </>
  );
}
function LimitesIaPedido({
  config,
  alterar,
}: Readonly<{
  config: ConfiguracaoIaPedido;
  alterar: <K extends keyof ConfiguracaoIaPedido>(campo: K, valor: ConfiguracaoIaPedido[K]) => void;
}>): React.JSX.Element {
  const limites = [
    ['timeoutMs', 'Tempo máximo por chamada (ms)', 1000, 15000],
    ['maxTokensSaida', 'Tokens máximos por resposta', 256, 2048],
    ['maxConsultasPedido', 'Chamadas máximas por pedido', 1, 30],
    ['maxConsultasDia', 'Chamadas máximas por dia nesta instalação', 1, 5000],
    ['maxCaracteresContexto', 'Caracteres máximos de contexto', 2000, 16000],
  ] as const;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {limites.map(([campo, label, min, max]) => (
        <label key={campo} className="campo">
          {label}
          <input
            className="entrada"
            type="number"
            min={min}
            max={max}
            value={config[campo]}
            onChange={(e) => {
              alterar(campo, Number(e.target.value));
            }}
          />
        </label>
      ))}
    </div>
  );
}
function useEditorIaPedido() {
  const [config, setConfig] = useState(configuracaoIaPedidoInicial);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [alterada, setAlterada] = useState(false);
  const carregada = useCargaIaPedido(setConfig, setMensagem);
  function alterar<K extends keyof ConfiguracaoIaPedido>(
    campo: K,
    valor: ConfiguracaoIaPedido[K],
  ): void {
    setConfig((c) => ({ ...c, [campo]: valor }));
    setAlterada(true);
  }
  async function salvar(): Promise<void> {
    setOcupado(true);
    try {
      const r = await window.painel.configuracaoIa.salvarPedido(
        validarConfiguracaoIaPedido(config),
      );
      if (r.ok) {
        setConfig(r.valor);
        setAlterada(false);
        setMensagem('Configuração IA salva. Teste o provedor antes do piloto.');
      } else setMensagem(r.erro.mensagem);
    } catch {
      setMensagem('Configuração inválida ou indisponível. Confira modelo e limites.');
    } finally {
      setOcupado(false);
    }
  }
  async function testar(): Promise<void> {
    setOcupado(true);
    try {
      const r = await window.painel.configuracaoIa.testarPedido();
      setMensagem(
        r.ok
          ? r.valor.disponivel
            ? 'IA respondeu ao pedido sintético. Nenhuma mensagem WhatsApp foi enviada.'
            : (r.valor.diagnostico?.mensagem ??
              'IA indisponível ou resposta inválida. Confira a chave e o modelo salvo; o fluxo por etapas continua funcionando.')
          : r.erro.mensagem,
      );
    } catch {
      setMensagem('O teste não confirmou a IA. O atendimento por etapas continua disponível.');
    } finally {
      setOcupado(false);
    }
  }
  return { config, carregada, ocupado, mensagem, alterada, alterar, salvar, testar };
}
function useCargaIaPedido(
  setConfig: (c: ConfiguracaoIaPedido) => void,
  setMensagem: (s: string) => void,
): boolean {
  const [carregada, setCarregada] = useState(false);
  useEffect(() => {
    let ativo = true;
    void window.painel.configuracaoIa
      .pedido()
      .then((r) => {
        if (!ativo) return;
        if (r.ok) {
          setConfig(r.valor);
          setCarregada(true);
        } else setMensagem(r.erro.mensagem);
      })
      .catch(() => {
        if (ativo) setMensagem('Não foi possível consultar a configuração IA.');
      });
    return () => {
      ativo = false;
    };
  }, [setConfig, setMensagem]);
  return carregada;
}
