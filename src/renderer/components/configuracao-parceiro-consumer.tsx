import { useEffect, useState } from 'react';
import type { EstadoCredencialParceiroConsumer } from '@contracts/configuracao-parceiro-consumer';

export function ConfiguracaoParceiroConsumer(): React.JSX.Element {
  const { estado, token, ocupado, mensagem, emitir } = useConfiguracaoParceiroConsumer();

  return (
    <section className="mt-6 rounded-lg border border-border p-4">
      <h3 className="text-sm font-medium">API do Parceiro Consumer</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        A credencial identifica esta loja quando o Consumer consulta o vHUB. A emissão ainda não
        ativa o servidor nem envia pedidos; as URLs serão apresentadas após a configuração de rede.
      </p>
      <CamposConfiguracaoConsumer />
      <p className="mt-3 text-sm" aria-live="polite">
        {estado === null
          ? 'Consultando configuração...'
          : estado.configurada && !estado.revogada
            ? 'Token ativo nesta loja'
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
        <dt>Polling (GET)</dt>
        <dd>URL indisponível até iniciar o serviço.</dd>
        <dt>Detalhes do pedido (GET)</dt>
        <dd>URL indisponível até iniciar o serviço.</dd>
        <dt>Status do pedido (POST)</dt>
        <dd>URL indisponível até iniciar o serviço.</dd>
        <dt>Detalhes devolvidos (POST)</dt>
        <dd>URL indisponível até iniciar o serviço.</dd>
      </dl>
    </div>
  );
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
