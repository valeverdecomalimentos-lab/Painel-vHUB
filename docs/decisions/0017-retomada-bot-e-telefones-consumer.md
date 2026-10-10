# ADR-0017 — Retomada individual do bot e telefones Consumer

- **Status:** Aceito
- **Data:** 2026-10-10
- **Decisor:** proprietário, que autorizou liberar a conversa de teste e corrigir telefones ausentes
- **Códice:** §18, §30, §39, §43, §65–§70, §72–§73, §98

## Contexto e problema

Conversas transferidas para uma pessoa permanecem suspensas ao reconectar o WhatsApp, conforme o
[ADR-0015](0015-personalized-whatsapp-service.md), mas faltava uma ação operacional de retomada.
A importação omitia `FONEPRINCIPAL` e `FONERECADOS`, presentes no schema real Consumer;
mostrar somente `FONECELULAR` fazia cadastros válidos parecerem sem telefone.

Como corrigir essas lacunas sem reativar todos os atendimentos, reenviar entradas antigas ou
reescrever snapshots financeiros fechados?

## Opções e avaliação

| Critério               | Retomar todos e regravar snapshot | Retomada individual e complemento aditivo | Retomada individual e exigir outro backup    |
| ---------------------- | --------------------------------- | ----------------------------------------- | -------------------------------------------- |
| Custo                  | baixo inicial                     | moderado                                  | moderado                                     |
| Risco                  | alto: outros atendimentos/dados   | baixo: alvo e campos restritos            | baixo, mas impede reparar a cópia disponível |
| Complexidade           | baixa                             | moderada: auditoria e migração            | baixa                                        |
| Performance            | regrava grupos financeiros        | só complementa contatos faltantes         | requer nova extração e novo snapshot         |
| Segurança              | não preserva suspensão            | confirmação individual e vínculo único    | preserva suspensão e vínculo único           |
| Manutenibilidade       | perde evidência original          | regra explícita e testável                | operador precisa gerar nova cópia            |
| Migração               | modifica registro fechado         | aditiva e transacional                    | mantém a lacuna até outro backup             |
| Compatibilidade futura | fraca                             | preserva DTOs anteriores e origem         | depende da disponibilidade da fonte          |

## Decisão

Retomada individual, confirmada e auditada, acompanhada de complemento aditivo de telefones.
O operador escolhe uma conversa da loja ativa. A gravação exige estado humano e a versão do estado
visualizado; alteração concorrente recusa a confirmação. A conversa passa para encerrada para que
uma próxima entrada possa iniciar saudação/menu. Não se cria saída no momento da retomada.

Um marco durável bloqueia respostas a entradas anteriores, inclusive as que aguardavam na fila.
Opt-out atrasado continua registrado, sem resposta retroativa nem regressão do estado.
O timestamp do WhatsApp possui precisão de segundos: uma entrada nesse mesmo segundo pode ser
conservadoramente ignorada; a próxima mensagem após esse instante retoma o fluxo.

Os campos Consumer mantêm significados separados. Telefone principal e celular podem participar do
vínculo financeiro único ao número verificado; recados nunca autoriza consulta financeira. Perfil
administrativo é acessado por ID e não exige telefone. Não se infere telefone a partir do nome.

Para snapshots anteriores, a extração do mesmo checksum pode preencher somente os dois campos
faltantes de contato em uma tabela auxiliar. IDs, contagens e todos os campos originais dos contatos
precisam coincidir. Complemento já confirmado diferente provoca rollback. Os demais grupos,
metadados, checksum e datas originais permanecem intactos; a validade de 48 horas não renova.

## Consequências e alternativas rejeitadas

- Suspensões de outras conversas e preferências de mensagens são preservadas.
- Auditoria local segue a retenção operacional existente de 365 dias.
- A ação não confirma pedidos, pagamentos ou entrega nem habilita campanha ou IA.
- Reset global ou retomada automática por reconexão foi rejeitado por interromper atendimento humano.
- Reescrever registros fechados ou fabricar data recente foi rejeitado por destruir evidência de origem.
- Exigir outro backup foi rejeitado: a cópia local validada já contém os campos omitidos.
- Dados ausentes na fonte não são preenchidos: esses clientes mantêm perfil, mas não ganham número inventado.

## Migração e reavaliação

Schema da projeção SQLite Consumer v2→v3 aditivo; v1 continua suportado com origem desconhecida. Histórico financeiro
não é reimportado sobre o snapshot existente. A auditoria de retomada é uma tabela aditiva no banco
operacional existente, compartilhando a fila de transações do atendimento.

Reavaliar se o Consumer mudar o significado dos campos, se houver autenticação de vários operadores
ou se for aprovado um timeout de atendimento humano. Timeout e reativação de todos não são padrão.

Donos das regras: [Fonte Consumer](../domains/fonte-consumer.md) e
[Atendimento personalizado](../domains/atendimento-personalizado.md).
