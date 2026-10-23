import { useState } from 'react';
import type { ComandoCampanha, ResumoCampanha } from '@contracts/campanhas';
import { ResultadosDestinatariosCampanha } from './resultados-destinatarios-campanha';
export function RevisaoCampanha({
  campanha: c,
  operador,
  ocupado,
  testar,
  comandar,
}: Readonly<{
  campanha: ResumoCampanha;
  operador: string;
  ocupado: boolean;
  testar: () => void;
  comandar: (acao: ComandoCampanha['acao']) => void;
}>): React.JSX.Element {
  return (
    <section className="bloco-perfil space-y-3" aria-label="Revisão da campanha">
      <h3 className="font-semibold">3. Confira a prévia e teste</h3>
      <p className="text-sm">
        {c.total} clientes · intervalo de {c.intervaloSegundos}s · divulgação promocional
      </p>
      <p className="text-xs text-muted-foreground">
        Operador: {operador} · Conferência em{' '}
        {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
          new Date(),
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        Duração mínima estimada: {Math.ceil((c.total * c.intervaloSegundos) / 60)} min. O envio para
        quando a autorização do teste completa uma hora.
      </p>
      <p className="whitespace-pre-wrap break-words rounded-xl border bg-muted p-4 text-sm">
        {c.previa}
      </p>
      <p className="text-sm">
        Teste para {c.telefoneTesteMascarado} ·{' '}
        {c.testeEstado === 'aceito' ? 'aceito pelo WhatsApp' : c.testeEstado}
      </p>
      {c.testeEstado === 'pendente' ? (
        <button className="botao-primario" type="button" disabled={ocupado} onClick={testar}>
          Enviar somente o teste
        </button>
      ) : null}
      {c.estado === 'pronta' ? (
        <ConfirmacaoCampanha c={c} ocupado={ocupado} comandar={comandar} />
      ) : null}
      {c.aviso ? (
        <p role="status" className="text-sm">
          {c.aviso}
        </p>
      ) : null}
    </section>
  );
}
export function HistoricoCampanhas({
  campanhas,
  ocupado,
  comandar,
  revisar,
}: Readonly<{
  campanhas: readonly ResumoCampanha[];
  ocupado: boolean;
  comandar: (c: ResumoCampanha, acao: ComandoCampanha['acao']) => void;
  revisar: (c: ResumoCampanha) => void;
}>): React.JSX.Element {
  return (
    <section className="space-y-3" aria-label="Acompanhamento de campanhas">
      <h3 className="font-semibold">Acompanhamento</h3>
      {campanhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">As campanhas preparadas aparecerão aqui.</p>
      ) : null}
      {campanhas.map((c) => (
        <RelatorioCampanha
          key={c.id}
          c={c}
          ocupado={ocupado}
          comandar={comandar}
          revisar={revisar}
        />
      ))}
    </section>
  );
}
function rotuloEstado(estado: ResumoCampanha['estado']): string {
  return {
    rascunho: 'Prévia preparada',
    pronta: 'Teste concluído',
    em_execucao: 'Enviando',
    pausada: 'Pausada',
    cancelada: 'Cancelada',
    concluida: 'Concluída',
  }[estado];
}

function RelatorioCampanha({
  c,
  ocupado,
  comandar,
  revisar,
}: Readonly<{
  c: ResumoCampanha;
  ocupado: boolean;
  comandar: (c: ResumoCampanha, acao: ComandoCampanha['acao']) => void;
  revisar: (c: ResumoCampanha) => void;
}>): React.JSX.Element {
  return (
    <article className="bloco-perfil space-y-2">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{c.titulo}</strong>
        <span className="selo-operacional">{rotuloEstado(c.estado)}</span>
      </div>
      <p className="text-sm">
        {c.aceitos}/{c.total} aceitos pelo WhatsApp · {c.pendentes} pendentes · {c.bloqueados}{' '}
        bloqueados · {c.falhas} falhas · {c.indeterminados} indeterminados · {c.cancelados}{' '}
        cancelados
      </p>
      <p className="text-xs text-muted-foreground">
        Aceito pelo WhatsApp não confirma leitura ou entrega. Envios indeterminados não são
        repetidos.
      </p>
      {c.aviso ? (
        <p role="status" className="text-sm">
          {c.aviso}
        </p>
      ) : null}
      <AcoesCampanha c={c} ocupado={ocupado} comandar={comandar} />
      {['rascunho', 'pronta'].includes(c.estado) ? (
        <button
          type="button"
          className="botao-secundario"
          disabled={ocupado}
          onClick={() => {
            revisar(c);
          }}
        >
          Conferir prévia de {c.titulo}
        </button>
      ) : null}
      <ResultadosDestinatariosCampanha resultados={c.resultados} />
    </article>
  );
}

function ConfirmacaoCampanha({
  c,
  ocupado,
  comandar,
}: Readonly<{
  c: ResumoCampanha;
  ocupado: boolean;
  comandar: (acao: ComandoCampanha['acao']) => void;
}>): React.JSX.Element {
  const [conferido, setConferido] = useState(false);
  return (
    <>
      <label className="flex gap-2 text-sm">
        <input
          type="checkbox"
          checked={conferido}
          onChange={(e) => {
            setConferido(e.target.checked);
          }}
        />
        Recebi e conferi o teste e autorizo enviar para os {c.total} clientes selecionados.
      </label>
      <p className="text-xs text-muted-foreground">
        O teste vale por uma hora. Alterar conteúdo, intervalo, imagem ou seleção exige uma nova
        prévia e um novo teste.
      </p>
      <button
        className="botao-primario"
        type="button"
        disabled={ocupado || !conferido}
        onClick={() => {
          comandar('iniciar');
        }}
      >
        Iniciar envio para {c.total} clientes
      </button>
    </>
  );
}

function AcoesCampanha({
  c,
  ocupado,
  comandar,
}: Readonly<{
  c: ResumoCampanha;
  ocupado: boolean;
  comandar: (c: ResumoCampanha, acao: ComandoCampanha['acao']) => void;
}>): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-2">
      {c.estado === 'em_execucao' ? (
        <button
          type="button"
          disabled={ocupado}
          className="botao-secundario"
          onClick={() => {
            comandar(c, 'pausar');
          }}
        >
          Pausar {c.titulo}
        </button>
      ) : null}
      {c.estado === 'pausada' ? (
        <button
          type="button"
          disabled={ocupado}
          className="botao-secundario"
          onClick={() => {
            comandar(c, 'retomar');
          }}
        >
          Retomar pendentes de {c.titulo}
        </button>
      ) : null}
      {!['cancelada', 'concluida'].includes(c.estado) ? (
        <button
          type="button"
          disabled={ocupado}
          className="botao-secundario"
          onClick={() => {
            comandar(c, 'cancelar');
          }}
        >
          Cancelar {c.titulo}
        </button>
      ) : null}
    </div>
  );
}
