import { useEffect, useState } from 'react';
import type {
  EstadoCredencialParceiroConsumer,
  EstadoServicoParceiroConsumer,
} from '@contracts/configuracao-parceiro-consumer';
import { CatalogoParceiroConsumer } from './catalogo-parceiro-consumer';

export function ConfiguracaoParceiroConsumer(): React.JSX.Element {
  const { estado, token, ocupado, mensagem, emitir } = useConfiguracaoParceiroConsumer();

  return (
    <section className="mt-6 rounded-lg border border-border p-4">
      <h3 className="text-sm font-medium">API do Parceiro Consumer</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        A credencial identifica esta loja quando o Consumer consulta o vHUB. Inicie a API local
        abaixo para testar a conexão no mesmo computador.
      </p>
      <p
        className="mt-3 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm"
        role="status"
      >
        <strong>O envio ao Consumer exige conferência manual neste teste.</strong> Importe o
        cardápio exportado e confira cada pedido em Pedidos e cozinha. Token e URLs confirmam apenas
        a conexão; a publicação fica registrada por pedido e não deve ser repetida sem consultar o
        estado.
      </p>
      <CamposConfiguracaoConsumer />
      <CatalogoParceiroConsumer />
      <p className="mt-3 text-sm" aria-live="polite">
        {estado === null
          ? 'Consultando configuração...'
          : estado.configurada && !estado.revogada
            ? 'Token ativo; publicação manual disponível em cada pedido elegível'
            : 'Nenhum token ativo nesta loja'}
      </p>
      {estado !== null && (!estado.configurada || estado.revogada) ? (
        <button
          className="mt-3 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
          disabled={ocupado}
          onClick={() => {
            void emitir();
          }}
          type="button"
        >
          {ocupado ? 'Emitindo...' : 'Gerar token desta loja'}
        </button>
      ) : null}
      {token === null ? null : (
        <label className="mt-3 block text-sm">
          Token exibido somente nesta emissão
          <input
            className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
            readOnly
            type="text"
            value={token}
          />
        </label>
      )}
      <ServicoParceiroConsumer credencialAtiva={estado?.configurada === true && !estado.revogada} />
      {mensagem === null ? null : (
        <p className="mt-2 text-sm" role="status">
          {mensagem}
        </p>
      )}
    </section>
  );
}

function CamposConfiguracaoConsumer(): React.JSX.Element {
  return (
    <div className="mt-3 rounded-md bg-muted p-3 text-sm">
      <p className="font-medium">Campos da tela “Configurar API do Parceiro”</p>
      <dl className="mt-2 grid gap-1 sm:grid-cols-[minmax(11rem,auto)_1fr]">
        <dt>Nome do parceiro</dt>
        <dd>vHUB</dd>
        <dt>CNPJ e Razão Social</dt>
        <dd>Dados do responsável legal pelo parceiro; ainda não configurados.</dd>
        <dt>URL da Logo</dt>
        <dd>Endereço público da logo; ainda não configurado.</dd>
        <dt>Token de Acesso</dt>
        <dd>Emitido abaixo para a loja ativa.</dd>
        <dt>Quatro URLs GET/POST</dt>
        <dd>Disponíveis abaixo quando o serviço local for iniciado.</dd>
      </dl>
    </div>
  );
}

function ServicoParceiroConsumer({
  credencialAtiva,
}: Readonly<{ credencialAtiva: boolean }>): React.JSX.Element {
  const { estado, ocupado, mensagem, mudar, atualizar } = useServicoParceiroConsumer();
  return (
    <div className="mt-4 rounded-lg border border-border p-3 text-sm">
      <p className="font-medium">Serviço local para testar a conexão</p>
      <p className="mt-1 text-muted-foreground">
        Funciona apenas se o Consumer estiver neste mesmo computador. Pedidos conferidos podem ser
        disponibilizados manualmente em Pedidos e cozinha.
      </p>
      <ControlesServicoParceiro
        credencialAtiva={credencialAtiva}
        ativo={estado?.ativo === true}
        ocupado={ocupado}
        mudar={mudar}
        atualizar={atualizar}
      />
      {estado?.urls ? (
        <UrlsServicoParceiro urls={estado.urls} />
      ) : (
        <p className="mt-2 text-muted-foreground">As URLs aparecem após iniciar a API local.</p>
      )}
      {estado?.ativo ? <DiagnosticoChamadasParceiro estado={estado} /> : null}
      {mensagem ? (
        <p className="mt-2" role="status">
          {mensagem}
        </p>
      ) : null}
    </div>
  );
}

function DiagnosticoChamadasParceiro({
  estado,
}: Readonly<{
  estado: Extract<EstadoServicoParceiroConsumer, { ativo: true }>;
}>): React.JSX.Element {
  const { chamadas } = estado;
  return (
    <div className="mt-3 rounded-md bg-muted p-3 text-sm" aria-live="polite">
      <p>
        {estado.ultimaConsultaEm
          ? `Última chamada autenticada: ${new Date(estado.ultimaConsultaEm).toLocaleString('pt-BR')}`
          : 'Nenhuma chamada autenticada nesta sessão.'}
      </p>
      <p className="mt-2">Chamadas autenticadas por rota nesta sessão:</p>
      <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3">
        <dt>Polling (GET)</dt>
        <dd>{chamadas.polling}</dd>
        <dt>Detalhes do pedido (GET)</dt>
        <dd>{chamadas.detalhe}</dd>
        <dt>Status do pedido (POST)</dt>
        <dd>{chamadas.status}</dd>
        <dt>Detalhes recebidos (POST)</dt>
        <dd>{chamadas.retornoDetalhe}</dd>
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        Contam tentativas autenticadas, mesmo quando a resposta indica erro. Não comprovam que o
        Consumer aceitou um pedido. Use “Atualizar diagnóstico” para consultar os valores recentes.
      </p>
    </div>
  );
}

function ControlesServicoParceiro({
  credencialAtiva,
  ativo,
  ocupado,
  mudar,
  atualizar,
}: Readonly<{
  credencialAtiva: boolean;
  ativo: boolean;
  ocupado: boolean;
  mudar: (acao: 'iniciar' | 'parar') => Promise<void>;
  atualizar: () => Promise<void>;
}>): React.JSX.Element {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button
        className="rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50"
        disabled={!credencialAtiva || ocupado || ativo}
        onClick={() => {
          void mudar('iniciar');
        }}
        type="button"
      >
        Iniciar API local
      </button>
      <button
        className="rounded-md border border-border px-3 py-2 disabled:opacity-50"
        disabled={ocupado || !ativo}
        onClick={() => {
          void mudar('parar');
        }}
        type="button"
      >
        Parar API local
      </button>
      <button
        className="rounded-md border border-border px-3 py-2 disabled:opacity-50"
        disabled={ocupado}
        onClick={() => {
          void atualizar();
        }}
        type="button"
      >
        Atualizar diagnóstico
      </button>
    </div>
  );
}

function UrlsServicoParceiro({
  urls,
}: Readonly<{ urls: NonNullable<EstadoServicoParceiroConsumer['urls']> }>): React.JSX.Element {
  return (
    <div className="mt-3 grid gap-2">
      <CampoUrlParceiro titulo="URL do Polling (GET)" valor={urls.polling} />
      <CampoUrlParceiro titulo="URL para obter os detalhes do pedido (GET)" valor={urls.detalhe} />
      <CampoUrlParceiro titulo="URL para enviar o status do pedido (POST)" valor={urls.status} />
      <CampoUrlParceiro
        titulo="URL para enviar os detalhes do pedido (POST)"
        valor={urls.retornoDetalhe}
      />
      <p className="text-xs text-muted-foreground">
        O Consumer deve acrescentar o ID do pedido ao final da URL de detalhes. Confira esse formato
        na validação da versão instalada.
      </p>
    </div>
  );
}

function CampoUrlParceiro({
  titulo,
  valor,
}: Readonly<{ titulo: string; valor: string }>): React.JSX.Element {
  return (
    <label className="block">
      {titulo}
      <input
        className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 font-mono text-xs"
        readOnly
        value={valor}
      />
    </label>
  );
}

function useServicoParceiroConsumer() {
  const [estado, definirEstado] = useState<EstadoServicoParceiroConsumer | null>(null);
  const [ocupado, definirOcupado] = useState(false);
  const [mensagem, definirMensagem] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    void window.painel.consumer
      .servicoParceiro()
      .then((resultado) => {
        if (!ativo) return;
        if (resultado.ok) definirEstado(resultado.valor);
        else definirMensagem(resultado.erro.mensagem);
      })
      .catch(() => {
        if (ativo) definirMensagem('Não foi possível consultar o serviço local.');
      });
    return () => {
      ativo = false;
    };
  }, []);
  async function mudar(acao: 'iniciar' | 'parar'): Promise<void> {
    definirOcupado(true);
    definirMensagem(null);
    try {
      const resultado =
        acao === 'iniciar'
          ? await window.painel.consumer.iniciarServicoParceiro()
          : await window.painel.consumer.pararServicoParceiro();
      if (resultado.ok) definirEstado(resultado.valor);
      else definirMensagem(resultado.erro.mensagem);
    } catch {
      definirMensagem('Não foi possível confirmar o estado. Reabra esta seção antes de repetir.');
    } finally {
      definirOcupado(false);
    }
  }
  async function atualizar(): Promise<void> {
    try {
      const resultado = await window.painel.consumer.servicoParceiro();
      if (resultado.ok) definirEstado(resultado.valor);
      else definirMensagem(resultado.erro.mensagem);
    } catch {
      definirMensagem('Não foi possível atualizar o diagnóstico local.');
    }
  }
  return { estado, ocupado, mensagem, mudar, atualizar };
}

function useConfiguracaoParceiroConsumer() {
  const [estado, definirEstado] = useState<EstadoCredencialParceiroConsumer | null>(null);
  const [token, definirToken] = useState<string | null>(null);
  const [ocupado, definirOcupado] = useState(false);
  const [mensagem, definirMensagem] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    void window.painel.consumer
      .estadoParceiro()
      .then((resultado) => {
        if (!ativo) return;
        if (resultado.ok) definirEstado(resultado.valor);
        else definirMensagem(resultado.erro.mensagem);
      })
      .catch(() => {
        if (ativo) definirMensagem('Não foi possível consultar a configuração do parceiro.');
      });
    return () => {
      ativo = false;
    };
  }, []);

  async function emitir(): Promise<void> {
    definirOcupado(true);
    definirMensagem(null);
    try {
      const resultado = await window.painel.consumer.emitirTokenParceiro();
      if (resultado.ok) {
        definirToken(resultado.valor.token);
        definirEstado({ configurada: true, revogada: false });
        definirMensagem(
          'Token emitido para esta loja. Guarde-o agora: ele não será exibido novamente.',
        );
      } else definirMensagem(resultado.erro.mensagem);
    } catch {
      definirMensagem('Não foi possível confirmar a emissão. Consulte o estado antes de repetir.');
    } finally {
      definirOcupado(false);
    }
  }

  return { estado, token, ocupado, mensagem, emitir };
}
