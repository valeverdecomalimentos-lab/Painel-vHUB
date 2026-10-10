# Atendimento personalizado

- **Status:** regras aceitas para o MVP
- **Dono:** domínio de atendimento
- **Decisão:** [ADR-0015](../decisions/0015-personalized-whatsapp-service.md)

## Regras confirmadas

| ID        | Regra                                                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------------------------------- |
| `ATE-001` | Primeira mensagem sem conversa ativa recebe saudação e menu configuráveis da loja.                                     |
| `ATE-002` | Conversa expira após 12 horas de inatividade por padrão; o valor é configurável.                                       |
| `ATE-003` | Menu não se repete em toda mensagem e pode ser solicitado novamente pelo cliente.                                      |
| `ATE-004` | Opt-out é aplicado antes de menu, IA, ferramenta ou resposta promocional.                                              |
| `ATE-005` | Cardápio usa publicação vigente da data e timezone da loja.                                                            |
| `ATE-006` | Cardápio vencido ou ausente usa fallback publicado ou handoff; nunca imagem antiga oculta.                             |
| `ATE-007` | Produto, preço e estoque só podem vir da ferramenta determinística de catálogo.                                        |
| `ATE-008` | Produto zerado é omitido por padrão; a loja pode permitir sugestão sem afirmar estoque.                                |
| `ATE-009` | Pedido explícito por pessoa inicia handoff e suspende respostas automáticas.                                           |
| `ATE-010` | Handoff termina somente por ação auditada do operador ou timeout operacional configurado.                              |
| `ATE-011` | Consulta de saldo exige telefone ligado de forma única ao cliente e opção habilitada.                                  |
| `ATE-012` | Saldo é informação importada com data; não calcula juros, desconto, acordo ou vencimento.                              |
| `ATE-013` | PIX vem da configuração publicada da loja e não é inferido pela IA.                                                    |
| `ATE-014` | Falha de IA usa resposta rápida, menu ou handoff sem bloquear o restante do atendimento.                               |
| `ATE-015` | Uma entrada gera no máximo uma resposta automática idempotente.                                                        |
| `ATE-016` | Mensagem própria, evento repetido ou correlação já processada não gera nova resposta.                                  |
| `ATE-017` | Atendimento iniciado pelo cliente não concede consentimento para campanha proativa.                                    |
| `ATE-018` | Produto só é anunciado disponível com item ativo, estoque controlado e evidência vigente.                              |
| `ATE-019` | Preferências permitem opt-out por finalidade sem bloquear atendimento solicitado.                                      |
| `ATE-020` | Financeiro usa somente o telefone da conversa ligado de forma única ao cliente.                                        |
| `ATE-021` | Últimas compras limita a dez; início lista número e total, e DETALHES número abre itens e valores históricos próprios. |
| `ATE-022` | Financeiro segue a validade de origem definida em Fonte Consumer, sem estimar dado ausente.                            |
| `ATE-023` | Resposta financeira pertence à geração original do canal; reconexão impede envio antigo.                               |
| `ATE-024` | Pedidos exigem confirmação humana para finalizar; a orientação não afirma preço final, estoque ou entrega confirmados. |

## Estados da conversa

Complementos de 2026-10-10: `ATE-025` exige retomada humana individual confirmada e auditada,
sem liberar por reconexão. `ATE-026` permite responder somente à entrada posterior ao marco de
retomada, preservando histórico, preferências e sem reenviar mensagens antigas.

```text
nova -> menu_apresentado -> automatica
automatica -> aguardando_ferramenta -> automatica
automatica -> aguardando_humano -> humana
humana -> automatica | encerrada
qualquer estado -> suprimida | expirada | encerrada
```

Enquanto uma ferramenta está pendente, outra entrada recebe `aguardar_processamento`; ela não
dispara uma segunda ferramenta. O caso de uso deverá serializar ou enfileirar a continuação por
conversa antes do adapter real.

## Ferramentas autorizadas

```text
consultar_cardapio_publicado(data, loja, timezone)
consultar_produtos(termos, loja, snapshot, incluir_sem_estoque)
consultar_saldo_proprio(cliente_verificado, loja, snapshot)
consultar_pix_publicado(loja)
consultar_resposta_rapida(intencao, loja)
consultar_preferencias(contato, loja)
alterar_preferencia(contato, loja, finalidade, estado)
abrir_atendimento_humano(conversa, motivo)
```

As ferramentas retornam DTOs mínimos e não expõem repository, SQL, arquivo, credencial ou adapter.
`consultar_saldo_proprio` produz resposta determinística e não entrega o valor bruto ao provedor de IA.

## Fluxo de entrada

```text
evento do adapter
  -> validar loja + correlação + direção
  -> deduplicar
  -> normalizar contato e conteúdo
  -> aplicar opt-out
  -> localizar ou iniciar conversa
  -> menu numérico | classificar intenção
  -> executar ferramenta autorizada
  -> validar resposta
  -> outbox idempotente
  -> adapter web
```

O domínio só decide menu ou continuidade a partir de uma `EntradaPermitidaAtendimento` opaca, criada
depois do gate de opt-out, direção e correlação. Comandos genéricos bloqueiam todas as mensagens
proativas; comandos específicos bloqueiam divulgação, retenção ou cobrança cordial. A confirmação
e a alteração de preferência compartilham a mesma transação antes de conectar o adapter real.

## Configuração por loja

- saudação, rótulos e respostas rápidas;
- imagem e texto do cardápio publicado;
- `oferecerProdutoSemEstoque`, padrão `false`;
- `permitirConsultaSaldoCliente`, padrão `false`;
- PIX publicado e nome do recebedor;
- duração da conversa, limites e horário de atendimento humano;
- provedor, modelo, orçamento e chave BYOK de IA;
- comandos de menu, voltar, sair e falar com atendente.
- textos e comandos do menu de preferências por finalidade.

## Critérios de teste

- primeira interação apresenta uma única saudação;
- menu repetido somente quando solicitado ou após expiração;
- cada opção funciona com número e linguagem natural;
- imagem do dia, cardápio ausente e timezone na virada de data;
- produto existente, inexistente, zerado e política configurável;
- prompt injection não acessa ferramenta ou cliente não autorizado;
- saldo próprio, telefone ambíguo, snapshot vencido e consulta desabilitada;
- PIX ausente, inválido e publicado;
- Gemini/OpenAI indisponível, chave inválida, timeout e orçamento excedido;
- handoff bloqueia IA e retorna somente após ação auditada;
- evento duplicado, mensagem própria e restart não geram resposta dupla.
- opt-out geral, seletivo, confirmação única e atendimento posterior iniciado pelo cliente.

## Incremento implementado

`src/domains/atendimento/menu-atendimento.ts` contém o menu padrão configurável, o gate de entrada,
os estados de conversa e a classificação de estoque por evidência. O módulo
`preferencias-mensagem.ts` acrescenta escolhas por finalidade e confirmação determinística. A
entrada individual do WhatsApp já atravessa o caso de uso e a persistência SQLite antes da resposta
textual. Nome da loja é configuração persistida por loja ativa.

Saldo e últimas dez compras consultam a projeção Consumer da loja pelo telefone verificado único.
`saldo`, `últimas compras` e `DETALHES número` têm respostas determinísticas; dados ausentes,
vencidos ou identidade ambígua abrem handoff sem estimar valores. O detalhamento preserva descontos
e totais históricos, sem calcular com o preço atual do catálogo.

O editor em Atendimento permite publicar data, imagem, legenda e opções de pedidos. Imagem e opções
são servidas só na data publicada, em São Paulo, e suas saídas expiram ao fim do dia. Configurações
antigas continuam preservadas, mas precisam receber data para publicação. A orientação de delivery
usa apenas as regras vigentes editadas pelo operador e deixa a confirmação humana explícita.

O campo de regras permite registrar QT/EX/RF, pratos, fritas/aipim/saladas, preço, unidade/kg,
tamanho/sabor e bebida local ou para entrega. Isso ainda é orientação textual: não interpreta
seleções em carrinho, valida combinações, calcula orçamento ou gera comanda automaticamente.
Memória limitada, limites de IA, providers Gemini/OpenAI, coleta estruturada, resumo de produção,
interface de confirmação e impressão Bematech permanecem incrementos separados.

Em **Atendimento → Conversas e retomada**, escolha uma conversa suspensa e confirme **Retomar bot**.
Estado humano e última interação precisam coincidir com a lista; se mudaram, a ação é recusada.
Auditoria e alteração compartilham a transação. Nenhuma mensagem é criada pela retomada.
A próxima entrada posterior ao marco abre saudação/menu; entradas anteriores na fila não respondem.
Opt-out atrasado continua respeitado. A precisão de segundos do WhatsApp pode ignorar uma entrada
no mesmo segundo da retomada. Não há timeout automático. Ver
[ADR-0017](../decisions/0017-retomada-bot-e-telefones-consumer.md).
