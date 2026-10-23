# ADR-0022 — Pedidos dinâmicos de restaurante e hortifruti

- **Status:** Aceito
- **Data:** 2026-10-12
- **Decisor:** proprietário, após relatar alternativas agrupadas, excesso de perguntas e delivery sem distinção de setor
- **Códice:** §18, §30, §40, §57–§59, §65–§73, §98

## Decisão

Opção 1 continua cardápio/restaurante; opção 2 pergunta restaurante ou hortifruti antes de listar
pratos. Pedido conserva setor, rascunho, revisão e histórico na persistência existente. Campos
aditivos preservam registros anteriores como restaurante. Hortifruti recebe lista de produtos
e quantidades/unidades, modalidade, endereço, pagamento e confirmação para revisão humana.
Não faz orçamento, baixa, reserva de estoque ou confirmação comercial automática.

Editor apresenta cada alternativa em campo próprio, com adicionar/remover e numeração. Cadastro
anterior agrupado pode ser separado explicitamente no editor; não alterar silenciosamente
catálogo/snapshot de pedido em andamento. Nome abreviado só seleciona alternativa única; duplicidade
ou ambiguidade pergunta novamente. Nenhuma opção, quantidade ou observação pode ser presumida.

Mensagem com várias escolhas explícitas pode preencher vários campos de restaurante numa revisão,
reusando validação de evidência/catalogação. Quantidade/formato e guarnição/salada têm orientação
agrupada. FINALIZAR aceita continuar após observações do item já preservadas. Resumo completo e
confirmações do cliente e da loja permanecem obrigatórios. Sem IA, o caminho local continua.

Pergunta sobre produto de hortifruti consulta somente nomes ativos/visíveis do catálogo Consumer
vigente; resposta informa registro habitual, nunca disponibilidade atual. Ausência de registro não
prova ausência na loja. Estoque/preço final precisam de atendente. Não enviar clientes, saldos,
endereço ou banco integral à IA; classificar/consultar catálogo não atribui autoridade ao modelo.

Proprietário autorizou consulta financeira própria diária. A loja ativa já estava habilitada na
verificação local somente leitura; não alterar desativações de outras lojas. Não há envio proativo, limite diário artificial, cobrança,
alteração de valores ou consulta por nome. Telefone atual verificado, vínculo único, sessão e origem
verificável de até 48 horas continuam obrigatórios. Hora de conexão Firebird não comprova frescor
do saldo. Leitura viva de produção não foi autorizada/configurada; a fonte implementada permanece
snapshot isolado Consumer com data de origem, sem renovar validade pela importação. A projeção local
verificada não tinha origem válida demonstrável: o gate permanece bloqueando a divulgação até importar backup verificável.

## Complemento de navegação — 2026-10-12

Após reproduzir prato → 1 EX → batata e o handoff indevido, proprietário pediu comandos destacados,
blocos espaçados e navegação por número ou texto. A apresentação padrão pergunta guarnição e salada
separadamente, sem retirar a resposta combinada opcional. Resolvedor/evidência compartilham exato,
prefixo único e trecho significativo único, sem inferir partes de agrupamentos. Ambiguidade comum
pede escolha novamente; restrição, negação ou limite continuam sob gates humanos. Não alterar catálogo,
rascunho antigo, formato permitido, pagamento ou política de envio por causa da apresentação.

Escolhas curtas reconhecidas são resolvidas localmente mesmo com IA habilitada. Números pertencem
à etapa, inclusive entrega/endereço e confirmação. Preservar origem/PN/sessão/revisão e histórico;
conversa em handoff anterior exige retomada individual. Limites e operação pertencem a Pedidos assistidos.

## Alternativas

| Critério     | Questionário rígido de refeições       | Setor e preenchimento validado      | IA livre e checkout automático  |
| ------------ | -------------------------------------- | ----------------------------------- | ------------------------------- |
| Custo        | baixo                                  | local; IA opcional existente        | créditos e integração comercial |
| Risco        | cliente trava ou entra no setor errado | campos explícitos e revisão humana  | fatos e valores inventados      |
| Complexidade | baixa                                  | moderada, reutiliza pedido/outbox   | alta                            |
| Performance  | muitas entradas                        | várias escolhas por mensagem        | depende de rede/modelo          |
| Segurança    | fonte separada                         | nomes mínimos, financeiro segregado | contexto excessivo              |
| Manutenção   | regras rígidas                         | responsabilidades por setor         | prompts como regras             |
| Migração     | nenhuma                                | campos opcionais aditivos           | contrato comercial novo         |
| Evolução     | limitada                               | catálogo e evidência de pedido      | efeitos não autorizados         |

Donos: [Pedidos assistidos](../domains/pedidos-assistidos.md),
[Atendimento](../domains/atendimento-personalizado.md) e [Fonte Consumer](../domains/fonte-consumer.md).
Não inferir estoque pelo cadastro, unidade pelo nome, endereço por nome ou pagamento recebido.
