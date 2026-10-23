# ADR-0024 — Retomada segura de rascunho interrompido

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-13
- **Decisor:** proprietário, após diagnóstico de cancelamento por saudação/expiração
- **Códice:** §18, §30, §40, §57–§59, §65–§73, §98

## Decisão

Saudação ou expiração não descartam um rascunho. Na entrada do cliente, oferecer
**1 — Continuar**, **2 — Recomeçar**, **3 — Atendente**, aceitando também texto.
A escolha é durável, separada da etapa e vinculada à revisão do pedido. Recomeçar cancela apenas
rascunho, mantendo histórico, e abre menu. MENU explícito mantém seu reinício autorizado no ADR-0023.

Continuar só retoma a pergunta pendente; o número da retomada não preenche campo nem confirma.
Conferir data/vigência e snapshot dos pratos antes da retomada. Oferta alterada/vencida requer
atendente, preservando escolhas/observações. Hortifruti/setor indefinido não depende de prato do dia.
Endereço Consumer não é republicado sem a verificação existente de telefone/origem/sessão.

Sem confirmação final, pedido permanece rascunho. Sem aprovação humana, não autoriza produção,
impressão ou checkout. Não introduzir lembrete de abandono nem repetir ajuda de cinco minutos.
Não destravar atendente assumido, ferramenta pendente ou supressão. Esses estados mantêm MENU.

## Alternativas

| Critério     | Cancelar ao voltar            | IA decide como retomar        | Escolha durável e validada                            |
| ------------ | ----------------------------- | ----------------------------- | ----------------------------------------------------- |
| Custo        | baixo; retrabalho             | rede/cota em cada retorno     | local, sem chamada necessária                         |
| Risco        | perda de intenção             | confirmação/escolha presumida | só decisão explícita                                  |
| Complexidade | baixa                         | prompts e memória livre       | referência de pedido/revisão                          |
| Performance  | rápida, repetitiva            | dependente do provider        | leitura SQLite e resposta local                       |
| Segurança    | surpreende o cliente          | expõe contexto excessivo      | dados preservados e ferramentas bloqueadas na escolha |
| Manutenção   | comportamentos inconsistentes | regras no prompt              | testes por etapa e CAS                                |
| Migração     | nenhuma                       | memória histórica adicional   | tabela aditiva, sem reescrever pedido                 |
| Evolução     | limitada                      | efeitos não autorizados       | fluxo reusável de restaurante/hortifruti              |

Cancelar por saudação e decisão livre da IA são rejeitados; escolha durável é aceita.

## Limites e recuperação

Reinício do aplicativo conserva escolha e rascunho, sem replay de outbox. Revisão divergente exige
reapresentar a escolha; intervenção humana/supressão não é removida. Falha transacional reverte
referência, pedido, conversa e saída juntos. Sem registro de pedido ativo, não interpretar escolha
antiga como retomada de outro pedido. Metadado mínimo segue retenção do rascunho, com exclusão
em cascata quando o pedido expira; preferências e suas confirmações permanecem.

Donos: [Pedidos assistidos](../domains/pedidos-assistidos.md),
[Atendimento](../domains/atendimento-personalizado.md) e
[Persistência](../domains/persistencia-atendimento.md). Reabrir decisão antes de novos envios de abandono,
cancelamento temporizado, extensão de retenção ou confirmação automática.
