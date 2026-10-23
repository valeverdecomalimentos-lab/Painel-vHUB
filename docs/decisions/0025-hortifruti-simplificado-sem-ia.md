# ADR-0025 — Hortifruti simplificado sem IA

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-13
- **Decisor:** proprietário, após pedir lista, modalidade e pagamento sem questionário de refeições
- **Códice:** §18, §30, §40, §57–§59, §65–§73, §98

## Decisão

Em 2 — Delivery e produtos → 2 — Hortifruti e produtos, mostrar o modelo de lista solicitado.
Receber produtos com quantidade/unidade explícitas; perguntar entrega ou retirada, endereço
somente quando necessário e forma de pagamento. A escolha válida do pagamento, com os demais
campos completos, encaminha o pedido e seu resumo à revisão da loja. Não exigir observação geral
nem um CONFIRMAR adicional nesse caminho. Restaurante conserva seu roteiro e confirmação.

Neste setor não chamar IA de pedidos nem IA contextual, inclusive durante espera por atendente.
Ajuda autorizada após cinco minutos permanece local e única, sem sugerir pratos ou alterar lista.
Consulta de nomes do catálogo existente continua determinística, sem IA e sem garantir estoque;
o modelo inicial não convida a perguntas. Endereço Consumer conserva telefone/origem/sessão e 48h.

Encaminhar não confirma estoque, preço, entrega ou pagamento recebido. A loja continua aprovando
antes da prévia/impressão manual; não há impressão física automática, cobrança ou efeito no PDV.
Interrupção, MENU, restrição alimentar, correção explícita, idempotência, histórico e retenção
conservam suas proteções. Pedido incompleto permanece rascunho. Mudança do endereço verificado
durante a finalização exige nova conferência, sem finalizar com endereço diferente silenciosamente.
Rascunhos anteriores em observação/CONFIRMAR continuam legíveis e não são finalizados pela atualização.

## Alternativas

| Critério     | Questionário compartilhado      | IA livre no hortifruti           | Lista e roteiro local curto              |
| ------------ | ------------------------------- | -------------------------------- | ---------------------------------------- |
| Custo        | local                           | rede e cota                      | local                                    |
| Risco        | abandono e excesso de perguntas | informações ou escolhas falsas   | campos explícitos e aprovação da loja    |
| Complexidade | poucas regras, muitas etapas    | prompts e contexto adicional     | transições existentes por setor          |
| Performance  | mais mensagens                  | depende de provedor              | finaliza solicitação após pagamento      |
| Segurança    | gates humanos                   | exposição desnecessária da lista | lista local; endereço verificado         |
| Manutenção   | confunde os dois setores        | regras no prompt                 | dono único e testes determinísticos      |
| Migração     | nenhuma                         | nova memória remota              | sem schema novo nem reescrever pedidos   |
| Evolução     | limitada                        | autoridade comercial indefinida  | IA futura exige nova decisão e validação |

Rejeitar IA livre e checkout comercial automático. Adotar roteiro curto sem remover a revisão
humana. Dono: [Pedidos assistidos](../domains/pedidos-assistidos.md).
