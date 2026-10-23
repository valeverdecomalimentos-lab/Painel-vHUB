import { useState } from 'react';
import type {
  PerfilComportamentalCliente,
  ReferenciaSnapshotConsumer,
} from '@contracts/operacoes-integracoes';

type Perfil = PerfilComportamentalCliente;
export function ComportamentoCliente({
  perfil,
  snapshot,
}: Readonly<{
  perfil: Perfil | undefined;
  snapshot: ReferenciaSnapshotConsumer;
}>): React.JSX.Element | null {
  if (!perfil) return null;
  const p = perfil;
  return (
    <section className="space-y-4" aria-label="Hábitos de compra">
      <div className="bloco-perfil space-y-3">
        <h3 className="font-semibold">Hábitos de compra</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Indicador titulo="Compras válidas" valor={String(p.comprasValidas)} />
          <Indicador titulo="Ticket médio" valor={moeda(p.ticketMedioCentavos)} />
          <Indicador titulo="Total comprado" valor={moeda(p.totalCentavos)} />
          <Indicador titulo="Sem comprar há" valor={dias(p.diasSemComprar)} />
        </div>
        <p className="text-xs text-muted-foreground">
          Todo o histórico válido disponível no snapshot, sem compras e itens excluídos.{' '}
          {p.comprasComValor} compras com valor informado; datas inválidas ou futuras ficam fora dos
          cálculos.
        </p>
        <p className="text-sm">
          Primeira compra: {data(p.primeiraCompraEm)} · Última: {data(p.ultimaCompraEm)}
        </p>
        <p className="text-sm">
          Intervalo médio: {dias(p.intervaloMedioDias)} · Mediana: {dias(p.intervaloMedianoDias)} ·{' '}
          {p.intervalosObservados} intervalos observados
        </p>
        <p className="text-sm">{textoAcompanhamento(p)}</p>
        <p className="text-xs text-muted-foreground">
          Origem: snapshot #{snapshot.id} · regra {p.versaoRegra}. O comportamento indica hábitos;
          não garante a próxima compra.
        </p>
      </div>
      <RotinaCliente perfil={p} />
      <CatalogoCliente perfil={p} />
      <LembreteCliente perfil={p} snapshot={snapshot} />
    </section>
  );
}
function Indicador({
  titulo,
  valor,
}: Readonly<{ titulo: string; valor: string }>): React.JSX.Element {
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <span className="block text-xs text-muted-foreground">{titulo}</span>
      <strong className="mt-1 block text-lg">{valor}</strong>
    </div>
  );
}
function RotinaCliente({ perfil: p }: Readonly<{ perfil: Perfil }>): React.JSX.Element {
  const semana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const recorrentes = p.diasPreferidos.filter((d) => d.compras >= 2);
  return (
    <div className="bloco-perfil space-y-2">
      <h3 className="font-semibold">Dias, horários e categorias</h3>
      <p className="text-sm">
        Dias recorrentes:{' '}
        {recorrentes
          .map((d) => `${semana[d.dia] ?? 'Sem dia'} (${String(d.compras)} compras)`)
          .join(' · ') || 'Ainda sem repetição suficiente'}
      </p>
      <p className="text-sm">
        Horários em São Paulo:{' '}
        {p.horariosPreferidos.map((h) => `${h.faixa} (${String(h.compras)} compras)`).join(' · ') ||
          'Sem histórico'}
      </p>
      <p className="text-sm">
        Categorias:{' '}
        {p.categorias.map((c) => `${c.nome} (${String(c.compras)} compras)`).join(' · ') ||
          'Sem categorias identificadas'}
      </p>
    </div>
  );
}
function CatalogoCliente({ perfil: p }: Readonly<{ perfil: Perfil }>): React.JSX.Element {
  return (
    <div className="bloco-perfil space-y-3">
      <h3 className="font-semibold">Produtos mais consumidos</h3>
      {p.produtos.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-2">Produto</th>
                <th className="p-2">Compras</th>
                <th className="p-2">Quantidade</th>
                <th className="p-2">Total registrado</th>
                <th className="p-2">Última compra</th>
              </tr>
            </thead>
            <tbody>
              {p.produtos.map((item) => (
                <tr key={item.produtoId} className="border-b">
                  <td className="p-2">
                    <strong>{item.nome}</strong>
                    <span className="block text-xs text-muted-foreground">
                      {item.categoria ?? 'Sem categoria'} ·{' '}
                      {item.compras >= 2 ? 'Recorrente' : 'Uma ocorrência'}
                    </span>
                  </td>
                  <td className="p-2">{item.compras}</td>
                  <td className="p-2">
                    {item.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}
                  </td>
                  <td className="p-2">{moeda(item.itensComValor ? item.totalCentavos : null)}</td>
                  <td className="p-2">{data(item.ultimaCompraEm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Sem itens válidos para identificar preferências.
        </p>
      )}
    </div>
  );
}
function LembreteCliente({
  perfil: p,
  snapshot,
}: Readonly<{ perfil: Perfil; snapshot: ReferenciaSnapshotConsumer }>): React.JSX.Element {
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState(false);
  const idade = Date.now() - Date.parse(snapshot.backupEm ?? '');
  const produto =
    p.comprasValidas >= 3 && idade >= 0 && idade <= 48 * 3600_000
      ? p.produtos.find((i) => i.compras >= 2 && i.disponivel)
      : undefined;
  const texto = produto
    ? `Olá, {{primeiro_nome}}! Passando para lembrar de ${produto.nome}. Se estiver precisando, quer que a gente confira as opções de hoje para você?`
    : null;
  return (
    <div className="bloco-perfil space-y-3">
      <h3 className="font-semibold">Caderno de lembretes</h3>
      <p className="text-sm text-muted-foreground">
        Uma sugestão baseada nas compras, para revisar e usar quando fizer sentido. Não envia
        mensagens automaticamente.
      </p>
      {texto ? (
        <>
          <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">{texto}</p>
          <button
            className="botao-secundario"
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(texto).then(
                () => {
                  setCopiado(true);
                  setErro(false);
                },
                () => {
                  setErro(true);
                },
              );
            }}
          >
            {copiado ? 'Texto copiado' : 'Copiar sugestão'}
          </button>
          <p className="text-xs text-muted-foreground">
            Confira preferências e contatos recentes antes da abordagem. Para uma divulgação geral,
            cole na aba Campanhas e selecione os destinatários.
          </p>
        </>
      ) : (
        <p className="text-sm">
          Ainda não há histórico recorrente com produto ativo, preço e disponibilidade informados em
          uma fonte vigente.
        </p>
      )}
      {erro ? (
        <p role="alert" className="text-sm">
          Não foi possível copiar. Selecione o texto da sugestão para copiar.
        </p>
      ) : null}
    </div>
  );
}
function textoAcompanhamento(p: Perfil): string {
  return {
    sem_historico: 'Ainda sem histórico para analisar.',
    amostra_insuficiente: 'Aguardando pelo menos três compras para avaliar o ritmo.',
    no_ritmo: 'Sem atraso relevante em relação ao ritmo observado.',
    acompanhar:
      'Vale acompanhar: a ausência já supera uma vez e meia o intervalo mediano das compras.',
  }[p.acompanhamento];
}
function moeda(centavos: number | null): string {
  return centavos === null
    ? 'Não informado'
    : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100);
}
function dias(valor: number | null): string {
  return valor === null
    ? 'Sem base'
    : `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`;
}
function data(valor: string | null): string {
  if (!valor) return 'Sem data';
  const instante = Date.parse(valor);
  return Number.isFinite(instante)
    ? new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      }).format(instante)
    : 'Sem data';
}
