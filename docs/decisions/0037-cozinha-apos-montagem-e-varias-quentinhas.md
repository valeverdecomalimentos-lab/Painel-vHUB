# ADR-0037 — Cozinha após montagem e várias quentinhas

> O [ADR-0042](0042-pedidos-individuais-conversa-e-impressao-automatica.md) refina as abas,
> admite combinações explícitas na mesma mensagem e autoriza impressão automática condicionada.
> As demais garantias desta decisão permanecem vigentes.

- **Status:** aceito pelo proprietário nesta sessão
- **Data:** 2026-10-20
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0020, 0033, 0034 e 0036

## Contexto e decisão

O proprietário relatou excesso de botões e rascunhos de conversas misturados aos pedidos para
cozinha. Pediu remover a linha do tempo da interface, mostrar pedidos depois das últimas escolhas
obrigatórias e preservar pratos, guarnições e saladas distintos na mesma comanda.

| Critério          | Misturar todos os abertos          | Cozinha e rascunhos separados            | Apagar rascunhos iniciais   |
| ----------------- | ---------------------------------- | ---------------------------------------- | --------------------------- |
| Operação          | muitas conversas sem pedido pronto | fila principal só com montagem encerrada | perde continuidade          |
| Impressão parcial | possível, pouco distinta           | escolha explícita na aba Rascunhos       | indisponível                |
| Compatibilidade   | mantém consulta antiga             | consultas novas aditivas                 | altera retenção e histórico |
| Interface         | todas as ações expostas            | imprimir em destaque, demais recolhidas  | não resolve ações           |

Foi escolhida a separação. O contrato preserva `todos`, `abertos` e `concluidos` e acrescenta
`cozinha` e `rascunhos`. A primeira é a visão padrão e inclui recebidos/em revisão e aprovados
não encerrados. Estado recebido continua exigindo montagem completa, modalidade, endereço quando
necessário, pagamento e troco quando exigido pelo roteiro; a aprovação manual existente permanece.
Na visão Rascunhos entram somente pedidos com itens ou lista de hortifruti, não contexto vazio de
menu/setor. Filtro por loja/grupo precede cursor e limite SQL, impedindo rascunhos de ocultar prontos.

## Comanda com várias escolhas

Quantidade indica unidades iguais daquela combinação. Depois de escolher guarnição/salada, o
cliente pode enviar MAIS e montar outro item, inclusive repetindo o prato com acompanhamentos
diferentes. O comando também funciona antes de responder modalidade, endereço, pagamento ou troco;
mostra novamente os pratos ativos e conserva dados já declarados. Não depende de IA nem inventa
quantidade ou interpreta um conjunto ambíguo como escolha única.

O limite existente de oito combinações e de cinquenta unidades por item é preservado. Excesso pede
ajuda humana sem apagar o pedido. Resumo e impressão mantêm cada combinação em bloco próprio. O
limite de tamanho da mensagem continua encaminhando à equipe quando necessário, sem truncamento.
MAIS não intercepta hortifruti ou pedido já recebido; acréscimos posteriores seguem o ADR-0036.

```mermaid
flowchart LR
  Conversa[Conversa e cardápio] --> Montagem[Rascunho com escolhas]
  Montagem --> Mais[MAIS: outro item]
  Mais --> Montagem
  Montagem --> Dados[Recebimento e pagamento necessários]
  Dados --> Previa[Prévia recebida]
  Previa --> Cozinha[Para cozinha: imprimir]
  Montagem --> Manual[Rascunhos: impressão manual opcional]
```

## Apresentação e limites

Cartões mostram quantidade, prato e acompanhamentos, entrega/pagamento e observações destacadas.
Imprimir é a ação principal; editar, visualizar e encerrar ficam em Mais ações. Casos que exigem
conferência mantêm aprovação explícita. Edição abre em janela com foco restaurado ao fechar.
Formatos antigos EX/RF, liberação manual, troco e solicitações antes/depois de imprimir permanecem
identificados. A linha do tempo sai da tela; revisões, motivos, auditoria e API de histórico são
preservados. Impressão e aviso de produção mantêm os controles do ADR-0036.

Foram rejeitados apagar históricos, promover conversa incompleta automaticamente, imprimir sem
ação do funcionário e agrupar escolhas diferentes no mesmo item por inferência. Reavaliar antes
de ampliar limites ou interpretar várias combinações livres em uma única mensagem.
