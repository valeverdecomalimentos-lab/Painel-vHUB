# ADR-0042 — Pedidos individuais, conversa adaptativa e impressão automática

- **Status:** Aceito pelo proprietário nesta sessão; implementação e piloto por capacidade
- **Data:** 2026-12-05
- **Decisores:** proprietário do projeto
- **Códice:** §30, §43, §57, §65–§70, §72–§75, §98

## Context

O proprietário relatou combinações de quentinhas agrupadas indevidamente, dificuldade de pedir
pratos diferentes, observações sem destinatário claro, dúvidas que repetem a pergunta do roteiro
e pedidos novos presos ao pedido anterior. Solicitou impressão automática para pedidos completos
inequívocos e conferência manual quando a automação não consegue resolver os detalhes. Confirmou
as abas Cozinha, Conferência, Rascunhos e Histórico.

Os ADRs 0036/0037 mantinham toda impressão manual. Esta decisão substitui somente essa restrição
para o caminho automático explicitamente configurado por loja. Regras de segurança, pausa humana,
revisão, dados financeiros e resultados indeterminados permanecem vigentes.

## Problem

Como receber pedidos naturais com escolhas individuais, recuperar mal-entendidos e imprimir
somente o que está completo e inequívoco, sem inventar escolhas nem duplicar efeitos?

## Options

- A — Manter o roteiro e todas as impressões manuais.
- B — Combinações explícitas, conversa local com IA opcional e impressão automática condicionada.
- C — Delegar montagem, decisões e impressão a um agente de IA livre.

## Evaluation

| Critério               | A — roteiro atual                   | B — automação condicionada                | C — agente livre                         |
| ---------------------- | ----------------------------------- | ----------------------------------------- | ---------------------------------------- |
| Custo                  | menor implementação; maior operação | testes e política explícita               | provedor e supervisão contínuos          |
| Risco                  | erros por repetição e redigitação   | ambiguidades bloqueiam efeito             | inferência comercial e efeitos indevidos |
| Complexidade           | baixa técnica; alta para cliente    | moderada e separada por responsabilidade  | alta e menos previsível                  |
| Performance            | sem IA; passos repetidos            | local primeiro; IA opcional               | dependente de rede/modelo                |
| Segurança              | intervenção humana em tudo          | reserva durável e revisão antes do efeito | exige controles que o modelo não garante |
| Manutenibilidade       | preserva limitações conhecidas      | contratos e testes por cenário            | comportamento menos reproduzível         |
| Migração               | nenhuma                             | campos opcionais; perfil antigo manual    | altera autoridade e operação             |
| Compatibilidade futura | não resolve integração natural      | linhas individuais e autoria única        | acoplamento ao provedor                  |

## Decision

Adotar B. Cada combinação tem prato, quantidade, acompanhamentos e observações próprios. A soma
de unidades deve ser preservada ao separar um grupo. Uma mensagem com várias combinações só pode
preencher o que está explícito; ambiguidade exige uma pergunta de associação ou conferência.
A interpretação local válida tem prioridade sobre uma proposta de IA que reduziria várias linhas
a uma só. Históricos anteriores conservam seu significado e não são reescritos.
Esclarecimento explícito do parser também prevalece sobre uma proposta parcial. A pendência
de associação é durável e impede recebimento/produção automática até resolução explícita;
modalidade e pagamento informados depois não autorizam uma versão anterior ainda em dúvida.

Dúvidas sobre opções e composição usam o cardápio vigente e preservam o pedido. Pedidos de ajuda
em linguagem natural não exigem que o cliente saiba o comando ATENDENTE. Tentativas repetidas sem
avanço mudam a orientação e, persistindo o mal-entendido, encaminham a conferência conservando a
mensagem e escolhas. Perguntas legítimas não consomem esse limite. Restrição alimentar sensível,
saldo, preço, estoque e pagamento confirmado continuam fora de qualquer inferência.

Um pedido explicitamente novo após recebimento abre outro identificador, preservando o anterior.
Pedido reconhecido em outro dia também pode iniciar novo contexto com publicação vigente.
Mensagem de acréscimo ou correção continua vinculada ao pedido anterior. Pausas de atendente e
supressão não são removidas para iniciar um pedido.

A loja pode ativar impressão automática com impressora salva. Configuração anterior ou ausente
permanece manual. O gatilho é um pedido recém-recebido, completo e elegível, depois do commit;
não é uma varredura de pedidos antigos. Pedido que exige atendente, revisão de observações ou
solicitação livre permanece na conferência. IA não concede autorização de impressão.

Manual e automático compartilham revisão, reserva persistida, verificação antes do spool e
conclusão. Tentativa prévia, interrupção ou resultado indeterminado impedem repetição automática.
Auditoria identifica `automacao_local`, sem atribuir a ação ao operador. Não há impressão real
durante testes. Quando a publicação ao Consumer assumir a cozinha, sua autoria exige corte
explícito antes de permitir impressão por dois sistemas.

As abas separam pedidos prontos, casos a conferir, montagem e encerrados. O filtro acontece por
loja antes do limite e da paginação, sem descartar pedidos que não cabem na primeira página.

## Consequences

O cliente pode conversar e montar combinações sem reiniciar o pedido. A loja reduz cliques para
pedidos seguros e concentra sua atenção nos demais. A política exige mais regressões, estados
explícitos e validação de revisão. O parser não compreende toda linguagem natural; casos incertos
continuam com a equipe. Impressão aceita pelo sistema operacional não comprova papel entregue.

## Rejected Alternatives

Manter todas as impressões manuais e exigir MAIS para qualquer combinação distinta foi reavaliado
por autorização explícita do proprietário. Ativar automaticamente perfis antigos, imprimir por
confiança da IA, copiar observações entre quentinhas, retomar pausas humanas ou repetir spool após
timeout foram rejeitados por risco de erro ou duplicação.

## Migration Impact

Somente campos opcionais e contratos aditivos; nenhum pedido anterior é reprocessado ou impresso.
A política é configurada pela interface por loja. Os limites de itens, quantidades e conteúdo
continuam válidos. Este ADR não autoriza cobrança, nova campanha, acesso ao Firebird de produção,
mudança de credencial ou publicação de pedidos ao Consumer.

O índice de unicidade passa a permitir vários pedidos recebidos do mesmo contato, mantendo
somente um rascunho em montagem. O índice novo de rascunhos é criado e a estrutura validada antes
da retirada do índice anterior; nenhum pedido é cancelado, aprovado ou apagado para abrir outro.
A leitura prioriza o rascunho e depois o recebido mais recente, com desempate estável.
Uma versão antiga pode recusar a base ao tentar recriar a restrição anterior quando já existem
vários recebidos. Retorno de versão exige ensaio em cópia; não fazer downgrade silencioso.

## Future Revisit Conditions

Reavaliar antes de habilitar impressão pelo Consumer, aumentar limites de combinações ou unidades,
permitir impressão de pedidos com observações não resolvidas, trocar impressora/canal de produção
ou ampliar as informações comerciais que podem ser afirmadas sem conferência humana.
