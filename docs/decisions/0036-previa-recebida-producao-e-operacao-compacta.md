# ADR-0036 — Prévia recebida, aviso de produção e operação compacta

- **Status:** aceito pelo proprietário nesta sessão
- **Data:** 2026-10-20
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0019, 0021, 0032 e 0034; atualiza o gatilho do ADR-0035

## Contexto e decisão

O proprietário pediu que chegar à prévia já signifique pedido recebido, sem outra resposta numérica.
Também autorizou avisar o cliente quando o funcionário imprimir a comanda e solicitou uma interface
compacta para pratos e clientes, com alerta do Windows para novos pedidos.

| Critério        | Confirmação adicional         | Receber na prévia e imprimir manualmente       | Produzir ao terminar montagem         |
| --------------- | ----------------------------- | ---------------------------------------------- | ------------------------------------- |
| Atrito          | exige outra resposta          | não exige resposta adicional                   | não exige resposta adicional          |
| Conferência     | cliente e equipe              | notinha para o cliente e equipe trata exceções | sem corte operacional humano          |
| Produção        | aprovação e impressão manuais | primeira impressão manual aceita pelo Windows  | independente da impressão             |
| Operação sem IA | funciona                      | funciona                                       | funciona, com maior risco operacional |

Foi escolhida a segunda opção. No restaurante, montagem completa e sem restrição ou conflito chega
à prévia como **pedido recebido e confirmado**, acompanhada da continuação diária configurada. Isso
encerra a coleta, sem afirmar valor final, pagamento recebido ou estoque garantido. Endereço Consumer
continua sujeito à verificação antes de aparecer na mensagem. Pedidos anteriores e hortifruti
preservam seus registros; campos de recebimento são opcionais e aditivos.

## Corte da impressão e mensagens

O funcionário pode imprimir o pedido recebido diretamente. A reserva verifica loja, revisão, estado,
conclusão e mensagens observadas que ainda aguardam processamento. O registro guarda a versão enviada
à impressão; novas mensagens não alteram esse documento em voo. Solicitações são preservadas literalmente
e destacadas na comanda, sem inventar bebida, preço ou quantidade. Correções não apagam escolhas anteriores.
Mensagens recebidas após o corte ficam explicitamente separadas; a equipe confere a nova solicitação.

A primeira impressão aceita pelo Windows registra produção e uma única mensagem ao contato original,
vinculada à sessão conectada e com validade de cinco minutos. Cancelamento, erro, resultado indeterminado,
prévia e impressão de rascunho não confirmam produção. Reimpressão não repete o aviso. Não há replay ou
retry automático após reinício ou reconexão. Sem canal pronto, a impressão continua disponível e a equipe
avisa o cliente manualmente. Aceitação da fila não comprova saída física do papel; a loja confere o equipamento.

Edição humana retira a marca de recebimento automático e volta ao fluxo manual de aprovação.
Histórico e produção anterior são preservados. A conclusão da impressão confere também o snapshot
reservado; imprimir um rascunho nunca o promove a produção nem enfileira aviso.

Restrições sensíveis, pedido por atendente/cancelamento, mídia ou mensagem que excede o limite suspendem
a automação e exigem conferência antes de nova impressão. O texto armazenável permanece preservado;
mensagem extensa deve ser conferida no WhatsApp, sem truncamento silencioso. Assunção humana, pausas,
opt-out, geração de conversa e isolamento por loja continuam obrigatórios.

## Interface e alertas

Slots aparecem em cartões, com os ativos destacados e no topo. Essa ordenação é apenas visual:
os índices e a ordem salva de publicação permanecem estáveis. A janela de edição reúne todos os
acompanhamentos. Data, mensagem inicial/imagem, pratos e continuação seguem a sequência do atendimento.

Clientes com formato de celular válido têm prioridade na lista. O perfil completo abre em janela,
com contato, endereço importado, compras e conta-corrente. Essa prioridade visual não autentica WhatsApp
nem amplia acesso financeiro. Notificação nativa usa texto genérico, sem dados pessoais; a janela pisca
na barra de tarefas até receber foco. Nova solicitação gera outro alerta; consulta ou reimpressão não.

## Alternativas rejeitadas e reavaliação

Foram rejeitados produção sem ação do funcionário, inclusão inferida de produtos e valores, correção
silenciosa de uma via já impressa, repetição automática de impressão/aviso e dependência de IA para
concluir coleta. Reavaliar antes de prometer produção efetiva por telemetria da impressora, interpretar
acréscimos como itens com preço ou enviar nova campanha após encerrar a conversa.

Referência técnica: [notificações Electron](https://www.electronjs.org/docs/latest/tutorial/notifications)
e [impressão Electron](https://www.electronjs.org/docs/latest/api/web-contents#contentsprintoptions-callback).
