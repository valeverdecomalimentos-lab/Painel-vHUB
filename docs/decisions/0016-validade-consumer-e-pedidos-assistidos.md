# ADR-0016 — Validade Consumer e publicação diária para pedidos assistidos

- **Status:** Aceito
- **Data:** 2026-10-10
- **Decisor:** proprietário do projeto, por confirmação na conversa
- **Códice:** §18, §30, §39, §43, §69, §98

## Contexto e decisão

O proprietário confirmou cardápio e opções editáveis por dia, finalização de pedidos por uma pessoa,
verificação diária da pasta de backup e bloqueio de informações financeiras vencidas. Este complemento
refina os ADRs [0007](0007-consumer-source.md) e [0015](0015-personalized-whatsapp-service.md).

A validade financeira conta da origem verificável do backup, não do download, da extração, da
importação ou da alteração do arquivo no Drive. Data desconhecida ou futura não autoriza divulgação.
A regra e seus limites pertencem a [Fonte Consumer](../domains/fonte-consumer.md).

Saldo é apresentado com o sinal e o valor importados, sem inferir dívida, crédito, juros ou acordo.
As dez últimas compras começam por número e total; detalhamento solicitado usa somente itens e valores
históricos da própria compra. Nenhum dado financeiro é enviado à IA.

O acompanhamento atual consulta metadados e notifica o operador, sem ativar importação automática.
A agenda persiste por loja e retoma verificações pendentes quando o aplicativo reabre. Aplicativo
fechado não executa tarefas; agendamento no Windows permanece uma capacidade separada.

Publicação diária inclui data, imagem, legenda e opções de pedidos editadas pelo operador. Configurações
anteriores sem data permanecem armazenadas, mas não são publicadas como cardápio de hoje. O fuso desta
instalação é `America/Sao_Paulo`; suportar outros fusos exige adaptar a publicação e sua expiração.

## Segurança e consequências

- Consulta exige autorização explícita da loja e associação única ao telefone verificado da conversa.
- LID pode ser resolvido apenas por associação nativa exata, nunca pelos seus dígitos ou pelo texto.
- Resposta financeira preserva a sessão/geração original e revalida prazo antes do envio.
- Reimportação do mesmo checksum não renova a origem, inclusive quando era desconhecida.
- Falha do Drive conserva a projeção; não transforma um dado vencido em atual.
- Pedido assistido não confirma compra, pagamento, estoque, entrega ou produção autonomamente.
- Publicações vencidas não enviam imagem nem opções de outro dia.

As regras de pedidos e o avanço de IA pertencem a
[Atendimento personalizado](../domains/atendimento-personalizado.md). Coleta estruturada,
resumo de produção, revisão operacional e impressão Bematech ainda exigem implementação e ensaio;
este ADR não declara essas capacidades prontas.
