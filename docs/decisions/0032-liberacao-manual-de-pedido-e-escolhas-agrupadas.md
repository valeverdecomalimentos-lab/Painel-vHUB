# ADR-0032 — Liberação manual de pedido e escolhas agrupadas

- **Status:** aceito
- **Data:** 2026-10-17
- **Decisor:** proprietário, nesta sessão
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0019, 0020, 0021 e 0022

## Contexto e problema

Clientes interrompem a montagem antes de informar modalidade/pagamento ou confirmar o resumo.
A equipe fica impedida de imprimir mesmo tendo escolhas suficientes para conferir pessoalmente.
O proprietário autorizou impressão manual de incompletos e interpretação mais dinâmica, com IA
opcional e funcionamento local preservado. Ausência de resposta não é confirmação do cliente.

## Opções e avaliação

| Critério               | Exigir conclusão do cliente     | Liberação humana com pendências        | Completar/imprimir automaticamente |
| ---------------------- | ------------------------------- | -------------------------------------- | ---------------------------------- |
| Custo                  | baixo técnico, alto operacional | incremental                            | alto em reconciliação              |
| Risco                  | abandono                        | pendências explícitas e revisão        | preparo ou recebimento presumido   |
| Complexidade           | fluxo atual                     | metadado aditivo e gates existentes    | novos efeitos automáticos          |
| Performance            | muitas mensagens                | escolhas agrupadas e operação local    | depende de inferência              |
| Segurança              | conservadora                    | revisão, pausa, CAS e isolamento       | insuficiente                       |
| Manutenibilidade       | rígida                          | domínio e contratos existentes         | heurísticas ocultas                |
| Migração               | nenhuma                         | campo opcional, sem reescrever pedidos | muda significado de dados          |
| Compatibilidade futura | limitada                        | origem humana distinguível             | confirmação ambígua                |

## Decisão

Permitir à equipe liberar um rascunho com pelo menos um prato escolhido ou lista de hortifruti
recebida, mesmo sem quantidade, formato, acompanhamentos, modalidade, pagamento ou confirmação
final do cliente. A liberação é ação explícita do operador, auditada e vinculada à revisão;
gravar `liberadoManualmente: true`, aprovar e pausar o bot atomicamente. Não usar esse campo para
confirmar automaticamente pedidos incompletos. Rascunho vazio, revisão antiga, pedido encerrado,
cardápio divergente e envio em andamento continuam recusados. Prévia e impressão manual mantêm
os gates atuais, inclusive antes do SDK; não imprimir ao chegar mensagem.

Comanda identifica liberação da loja sem confirmação final pelo cliente. Mostrar faltantes como
não informados, inclusive modalidade nula; não converter ausência em entrega, dinheiro, quantidade
1 ou sem salada. Edição preserva campos pendentes e exige nova liberação. Histórico anterior fica
intacto. Silêncio não finaliza, não cobra nem confirma recebimento.

Interpretar escolhas agrupadas explícitas de prato, quantidade, formato, guarnição, salada,
modalidade e pagamento. Reutilizar regras locais e validação por trechos; IA apenas propõe esses
campos e não inventa faltantes ou confirma pedidos. Preservar limites, cotas, revisão, sessão,
pausas e bloqueios de dados sensíveis. Endereços, finanças e identidade não entram na IA.
Na falha, ausência ou desabilitação da IA, atendimento local e liberação manual continuam.

## Consequências e alternativas rejeitadas

Rejeitada conclusão obrigatória pelo cliente por impedir a operação solicitada. Rejeitados
preenchimento por padrão e impressão automática por modificar escolhas e autoridade de preparo.
A equipe passa a responder pela conferência das pendências antes de usar a via impressa.
Ambiguidade ou restrição sensível continua encaminhando para pessoa. Não ativar IA, trocar
provedor/modelo, credenciais ou enviar mensagens a clientes durante a implementação.

## Migração e reavaliação

Campo opcional no JSON de pedido; dados existentes seguem legíveis. Versão antiga não deve ser
usada após gravar aprovados incompletos, pois não reconhece essa autorização humana. Sem migração
destrutiva, novos canais IPC ou alterações no Consumer. Reavaliar se houver impressão automática,
pagamento efetivo, preços, retomada automática de liberados ou preparação sem conferência humana.
