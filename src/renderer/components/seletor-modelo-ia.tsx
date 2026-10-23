import { useState } from 'react';
import type { ConfiguracaoIaPedido } from '@contracts/ia-pedido';
import { modeloGeminiValido, type ModeloGemini } from '@contracts/modelos-ia';
type Entrada = Readonly<{ config: ConfiguracaoIaPedido; alterarModelo: (modelo: string) => void }>;

export function SeletorModeloIa({ config, alterarModelo }: Entrada): React.JSX.Element {
  return config.provedor === 'gemini' ? (
    <SeletorGemini modelo={config.modelo} alterar={alterarModelo} />
  ) : (
    <label className="campo">
      Modelo da sua conta
      <input
        className="entrada"
        value={config.modelo}
        maxLength={100}
        onChange={(e) => {
          alterarModelo(e.target.value);
        }}
        placeholder="Identificador exato do modelo"
      />
    </label>
  );
}
function SeletorGemini({
  modelo,
  alterar,
}: Readonly<{ modelo: string; alterar: (modelo: string) => void }>): React.JSX.Element {
  const catalogo = useCatalogoGemini();
  const [manual, setManual] = useState(false);
  const atual = modeloGeminiValido(modelo) ? modelo : '';
  return (
    <div className="campo">
      <OpcoesModeloGemini atual={atual} catalogo={catalogo} alterar={alterar} />
      <button
        className="botao-secundario"
        type="button"
        disabled={catalogo.ocupado}
        onClick={() => {
          void catalogo.consultar();
        }}
      >
        {catalogo.ocupado ? 'Consultando Google…' : 'Atualizar modelos Gemini'}
      </button>
      <span className="text-xs text-muted-foreground">
        A lista consulta o Google com a chave do cofre. Não gera texto nem envia WhatsApp. O teste
        confirma acesso, cota e resposta estruturada.
      </span>
      <button
        className="text-left text-xs underline"
        type="button"
        onClick={() => {
          setManual((m) => !m);
        }}
      >
        Informar identificador manualmente
      </button>
      {manual ? (
        <label className="campo">
          Modelo da sua conta
          <input
            className="entrada"
            value={/^(?:AQ\.|AIza|sk-)/.test(modelo) ? '' : modelo}
            maxLength={100}
            onChange={(e) => {
              alterar(e.target.value);
            }}
            placeholder="gemini-… (não é a chave de API)"
          />
        </label>
      ) : null}
      {catalogo.mensagem ? (
        <p role="status" className="text-sm">
          {catalogo.mensagem}
        </p>
      ) : null}
    </div>
  );
}
function OpcoesModeloGemini({
  atual,
  catalogo,
  alterar,
}: Readonly<{
  atual: string;
  catalogo: ReturnType<typeof useCatalogoGemini>;
  alterar: (modelo: string) => void;
}>): React.JSX.Element {
  return (
    <>
      <label htmlFor="modelo-gemini">Modelo Gemini</label>
      <select
        id="modelo-gemini"
        className="entrada"
        value={atual}
        disabled={catalogo.ocupado}
        onChange={(e) => {
          alterar(e.target.value);
        }}
      >
        <option value="">Atualize a lista e escolha um modelo</option>
        {atual && !catalogo.modelos.some((m) => m.id === atual) ? (
          <option value={atual}>{atual} — salvo; acesso ainda não testado</option>
        ) : null}
        {catalogo.modelos.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nome} ({m.id})
          </option>
        ))}
      </select>
    </>
  );
}
function useCatalogoGemini() {
  const [modelos, setModelos] = useState<readonly ModeloGemini[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState('');
  async function consultar(): Promise<void> {
    setOcupado(true);
    try {
      const r = await window.painel.configuracaoIa.modelosGemini();
      setModelos(r.ok ? r.valor : []);
      setMensagem(
        r.ok
          ? r.valor.length
            ? 'Escolha um modelo, salve e teste antes de usar no atendimento.'
            : 'Nenhum modelo de texto compatível foi retornado. Confira o projeto da chave.'
          : r.erro.mensagem,
      );
    } catch {
      setModelos([]);
      setMensagem('Não foi possível consultar modelos. Confira a chave no cofre e a conexão.');
    } finally {
      setOcupado(false);
    }
  }
  return { modelos, ocupado, mensagem, consultar };
}
