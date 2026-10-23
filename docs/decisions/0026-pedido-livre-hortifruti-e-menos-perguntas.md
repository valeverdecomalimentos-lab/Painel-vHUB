# ADR-0026 — Pedido livre no hortifruti e menos perguntas

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-13
- **Decisor:** proprietário, após relatar loop de formato e abandono nas etapas opcionais
- **Códice:** §18, §30, §40, §57–§59, §65–§73, §98

## Contexto e decisão

O proprietário autorizou aceitar o pedido escrito pelo cliente sem obrigar formato produto,
quantidade e unidade por linha. Guardar o texto original do hortifruti, sem tradução necessária,
sem inferir unidades/quantidades/preços. Texto descritivo e dentro dos limites existentes permite
seguir para entrega/retirada, endereço necessário e pagamento. A loja confere o texto e qualquer
informação faltante antes da aprovação e impressão manual. IA permanece desligada nesse setor.

Na modalidade, reconhecer primeiro a resposta da etapa; não anexar ENTREGA/RETIRADA à lista.
Outros produtos podem continuar chegando antes dessa escolha. LISTA substitui explicitamente;
mensagem repetida não duplica, e comandos/restrições/dúvidas continuam protegidos. Rascunho antigo
retido por quantidade/unidade pode prosseguir por FINALIZAR ou modalidade, preservando seu texto.
Não reescrever o banco pelo upgrade nem finalizar ao voltar com OI/Continuar.

Pedido enviado antes do menu/setor conserva solicitação inicial num campo JSON opcional local.
Pedir o setor, sem obrigar o cliente a redigitar a lista; ao escolher hortifruti, aproveitar o texto.
Não divulgar essa solicitação à IA nem confundir pedido com saldo/documento/saudação/opções múltiplas.
Solicitações como "quero banana e repolho" podem iniciar o roteiro; comandos de menu/financeiro
mantêm prioridade. Comandos isolados, números, unidade sem produto e texto vazio não viram compra.
Falha ou excesso de linhas não apaga a solicitação inicial nem a lista anteriormente válida.

Restaurante aceita quantidade/formato compacto, como 1qt, além dos formatos já aceitos. Quantidade
não informada continua sendo perguntada, mas formato já informado não é perguntado de novo.
No contexto explícito QT, quantidade escrita como "uma pessoa" conserva o número declarado e
o texto original para conferência no resumo; não converter pessoas em quantidade de EX/RF.
Após a salada, ir diretamente à modalidade, sem exigir resposta a uma pergunta opcional de observação.
Observações podem ser escritas nessa etapa ou no resumo; MAIS antes da modalidade permite outro prato.
Rascunhos antigos em observação continuam legíveis; SEM OBSERVAÇÕES/NADA não viram nota de preparo.
Pagamento vai ao resumo/CONFIRMAR, sem perguntar observação geral outra vez. Observações já anotadas
permanecem; observação geral no resumo exige nova conferência.
Não transformar ausência de resposta, timeout, áudio/imagem sem leitura em confirmação ou nota vazia.

Nenhuma mudança de estoque, preço, saldo, recebimento, consentimento, retenção, autoridade comercial
ou política de envio proativo. Aprovação da loja e impressão manual continuam obrigatórias.

## Alternativas

| Critério     | Exigir lista estruturada      | Traduzir tudo por IA          | Texto original e roteiro local mais curto |
| ------------ | ----------------------------- | ----------------------------- | ----------------------------------------- |
| Custo        | local                         | rede e cota                   | local                                     |
| Risco        | loop e abandono               | quantidade/unidade inventadas | dados literais, conferência humana        |
| Complexidade | validação rígida              | prompts/memória/evidência     | reusa rascunho e transições               |
| Performance  | várias correções              | depende do provedor           | avança sem tradução                       |
| Segurança    | gates existentes              | lista pessoal em nuvem        | lista local, mesma proteção de endereço   |
| Manutenção   | duplica exigência do operador | regras escondidas no prompt   | dono único e testes de navegação          |
| Migração     | nenhuma                       | contrato de interpretação     | campo JSON opcional, sem reescrita        |
| Evolução     | pouco acessível               | dependência de IA             | interpretação opcional exige novo acordo  |

Rejeitar IA obrigatória e quantidade inferida. Aceitar registro literal sem checkout automático.
O `asa.txt` foi relido após salvamento: 338 linhas, com lista livre recusada, formato repetido,
resposta "uma pessoa", observação interrompida e pedido anterior ao setor não aproveitado.
Caracterizar com dados sintéticos equivalentes, sem copiar nome, telefone, endereço ou log real.
Donos e limites: [Pedidos assistidos](../domains/pedidos-assistidos.md).
