# Atendimento personalizado

- **Status:** regras aceitas para o MVP
- **Dono:** domínio de atendimento
- **Decisão:** [ADR-0015](../decisions/0015-personalized-whatsapp-service.md)

## Regras confirmadas

Fluxo atual de restaurante no [ADR-0036](../decisions/0036-previa-recebida-producao-e-operacao-compacta.md):
montagem completa chega à prévia já recebida e confirmada, junto da continuação configurada na
publicação. Não exige resposta final numérica. Novas solicitações ficam literais no pedido e
geram alerta local; após o início da impressão são identificadas separadamente. A primeira comanda
aceita pelo Windows gera um único aviso de produção pelo executor existente, com sessão/validade,
sem retry após reinício. Restrições sensíveis e pedidos por pessoa continuam encaminhando à equipe.
Hortifruti e registros anteriores conservam seu roteiro. Operação detalhada em
[Pedidos assistidos](pedidos-assistidos.md) e [Persistência](persistencia-atendimento.md).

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
| `ATE-021` | Até dez compras numeradas: resumo só ticket/data; posição abre itens/valores próprios da lista apresentada.            |
| `ATE-022` | Financeiro segue a validade de origem definida em Fonte Consumer, sem estimar dado ausente.                            |
| `ATE-023` | Resposta financeira pertence à geração original do canal; reconexão impede envio antigo.                               |
| `ATE-024` | Pedidos exigem confirmação humana para finalizar; a orientação não afirma preço final, estoque ou entrega confirmados. |

## Estados da conversa

Autorização reiterada pelo proprietário em 2026-10-16 no
[ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md): consulta reativa própria,
saldo importado e até dez compras. Saldo positivo é apresentado como saldo em aberto; zero/negativo
mantêm sinal e descrição neutra. Não calcular dívida pela soma do histórico. Nome, telefone digitado,
cadastro administrativo ou backup diário presumido não substituem identidade e origem verificadas.

Complemento solicitado pelo proprietário em 2026-10-16: lista de 1 a 10 mostra somente ticket e data,
sem total ou itens. O cliente escolhe a posição para detalhar; se houver menos compras, usar apenas
as posições existentes. Número sem lista ativa continua pertencendo ao menu normal. Data ausente
ou inválida é informada como tal, sem estimativa; data/hora sem fuso segue São Paulo.

A lista guarda a correspondência original por loja/contato, cliente, snapshot, validade, geração e
sessão. Nova origem, identidade ou ordem exige pedir a lista novamente, sem resolver a posição em
outra lista. MENU, nova navegação, expiração da conversa e intervenção humana retiram esse contexto.
Após um detalhe válido, outra posição da mesma lista continua disponível. O comando anterior
`DETALHES ticket` permanece restrito às dez compras próprias. Identidade e validade são reconferidas
em cada escolha; dados financeiros não são enviados à IA.

Diagnóstico de 2026-10-16: ausência de perfil único e validade da origem são falhas distintas.
Sem vínculo único, orientar conferência do cadastro, sem afirmar que a base está desatualizada,
revelar quantidade/nomes de cadastros ao cliente ou selecionar por nome. Backup vigente não remove
ambiguidade de telefone; a política humana posterior está registrada no ADR-0031 abaixo.

Complemento autorizado em 2026-10-16 no
[ADR-0031](../decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md): para `ATE-011` e `ATE-020`,
ignorar excluídos e resolver duplicados ativos pelo DATAINSERT mais recente, único e comprovado.
Data ausente, inválida, futura ou empate mantém bloqueio. Não escolher por código/nome/atividade
nem mesclar contas. A unicidade exigida passa a ser a do cadastro elegível após essa regra;
endereço e identificação administrativa conservam seus critérios anteriores.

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
Autorização de 2026-10-12 permite novas consultas próprias em dias seguidos, sem teto diário
artificial; origem verificável até 48h e sessão atual continuam obrigatórias. Conectar Firebird
ou verificar o Drive não torna um saldo antigo vigente. Ver [ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md).

O editor em Atendimento permite publicar data, imagem, legenda e opções de pedidos. Imagem e opções
são servidas só na data publicada, em São Paulo, e suas saídas expiram ao fim do dia. Configurações
antigas continuam preservadas, mas precisam receber data para publicação. A orientação de delivery
usa apenas as regras vigentes editadas pelo operador e deixa a confirmação humana explícita.

O campo de regras permite registrar QT/EX/RF, pratos, fritas/aipim/saladas, preço, unidade/kg,
tamanho/sabor e bebida local ou para entrega. Essas regras livres não são orçamento nem estoque;
refeições por slots agora têm montagem contextual conforme [Pedidos assistidos](pedidos-assistidos.md).
O editor diário também possui slots tipados: nome, publicação, acompanhamentos fixos, guarnição
opcional com escolhas editáveis e salada sempre incluída com opções. Slots ocultos não entram na
resposta. Guarnição não marcada nunca é oferecida para aquele prato. Regras e slots publicados
compartilham o limite de 3000 caracteres. A resposta preserva os nomes/números ativos mesmo quando
o texto completo ultrapassa a legenda: a regra está em
[Pedidos assistidos](pedidos-assistidos.md#exibição-dos-pratos-ativos).
Nunca indicar 2/delivery no rascunho já iniciado. Guarnição e salada têm
perguntas separadas e escolhas destacadas; detalhes pertencem a Pedidos assistidos.

**Cardápio** abre o catálogo diário; **Configurações → Consumer e backup** passa a reunir o monitor
e a importação. O editor anterior em Atendimento usa o mesmo endpoint, sem segunda fonte de catálogo.
A impressão manual do cardápio salvo é descrita em [Identidade da loja](identidade-loja.md).
A opção 1/cardápio inicia rascunho quando há slots vigentes; o próximo número escolhe prato. A
opção 2 pergunta restaurante ou hortifruti antes da montagem, sem misturar números com navegação global. Observações são
preservadas, e o resumo é conferido pelo cliente antes da revisão humana. IA opcional BYOK e
impressão manual após aprovação estão no [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md).
Não há orçamento, checkout Consumer, IA conversacional geral ou prova física da Bematech.

Complemento de 2026-10-17 no [ADR-0032](../decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md):
confirmação final do cliente não bloqueia a liberação manual da equipe para imprimir rascunho com
conteúdo. Ausências continuam explícitas; aprovação e pausa são humanas, sem envio automático.
Escolhas agrupadas de modalidade/pagamento são aproveitadas localmente e pela IA opcional com
validação literal. Operação e gates pertencem a Pedidos assistidos.

Em **Atendimento → Conversas e retomada**, escolha uma conversa suspensa e confirme **Retomar bot**.
Estado humano e última interação precisam coincidir com a lista; se mudaram, a ação é recusada.
Auditoria e alteração compartilham a transação. Nenhuma mensagem é criada pela retomada.
A próxima entrada posterior ao marco abre saudação/menu; entradas anteriores na fila não respondem.
Opt-out atrasado continua respeitado. Chegada local e sequência persistida separam entradas novas
da fila anterior, mesmo com relógio remoto diferente. Última interação das etapas usa a base local;
horário remoto continua evidência. Eventos legados sem esses campos usam bloqueio conservador.
Ver [ADR-0017](../decisions/0017-retomada-bot-e-telefones-consumer.md).

## MENU do cliente e ajuda após cinco minutos

O [ADR-0024](../decisions/0024-retomada-segura-rascunho-abandonado.md) distingue saudação/expiração
de reinício explícito: se há rascunho, primeiro oferece Continuar/Recomeçar/Atendente. Só uma nova
decisão do cliente reinicia as escolhas; MENU mantém seu comando explícito. Retomada não confirma
nem aprova pedidos e não cria mensagens automáticas de abandono. Regras/limites em Pedidos assistidos.

O [ADR-0023](../decisions/0023-reinicio-menu-e-continuidade-ia.md) complementa `ATE-025/026`:
**MENU** reinicia as etapas do próprio cliente inclusive em espera, ferramenta pendente, atendimento
humano ou conversa encerrada. Cancela apenas rascunho não confirmado, conservando o histórico.
Pedidos confirmados/aprovados, preferências e supressão não são removidos; não libera outros contatos.

Na espera sem operador assumido, há uma única ajuda aos cinco minutos e respostas às novas entradas.
**Assumir atendimento**, com confirmação individual e estado atualizado, pausa essa ajuda e a IA;
MENU permanece disponível. Aprovar/editar pedido também marca intervenção humana. Responder no
celular usa a pausa temporária do ADR-0028 abaixo, sem equivaler a Assumir permanente no painel.

IA habilitada usa Gemini, OpenAI ou servidor local já configurado, com limites diários compartilhados.
Escolhe ações estruturadas de acolhimento, orientação ou explicação da oferta vigente. Não é chat
geral, nem autoriza preço, estoque, preparo ou adequação alimentar. Não recebe financeiro/PII;
respostas das ferramentas, cardápio e etapas do pedido não são substituídas. Falha, modelo inválido
ou teto usam orientação local. ATENDENTE tem prioridade na própria resposta, sem sugestão/IA;
não transforma toda a espera em restrição financeira/médica.

Ajuda automática usa sessão originária e janela de um minuto após vencer a espera, sem drenar
atrasos de reinício/reconexão. Uma espera por pulso, sem disparo em lote. Resposta contextual
reconfere geração, chegada posterior, pedido, configuração e preferências. Consulta financeira
numérica/restrição preservam a natureza protegida da espera. Sugestões respeitam descadastros;
MENU não reinicia cotas. Envio já iniciado não é reversível.

## Restaurante com quentinha e troco

O [ADR-0033](../decisions/0033-quentinha-delivery-e-troco.md) encurta novos pedidos para QT,
quantidade, acompanhamentos e entrega/retirada. Dinheiro pergunta troco; cartão/PIX usam maquininha.
Reservas e consumo local pedem atendente. Política e compatibilidade pertencem a
[Pedidos assistidos](pedidos-assistidos.md#quentinha-para-entrega-ou-retirada).
O roteiro funciona sem IA e não envia declaração de troco ao provedor.

## Pausa por resposta direta da equipe

O [ADR-0028](../decisions/0028-pausa-por-mensagem-do-atendente.md), solicitado pelo proprietário,
pausa respostas daquele contato/loja por dez minutos desde a observação local de mensagem própria
externa aos envios identificados do aplicativo. Nova mensagem renova a janela; duplicata não renova.
SDK echo é excluído pelo ID de retorno, inclusive se chegar antes dele. Outras ferramentas da
mesma conta também causam pausa conservadora: `fromMe` não prova pessoa física.

Conferir par PN/LID nativo atual e pausar ambos. Não usar nome/cache como autorização financeira.
Falha de vínculo ou registro bloqueia conservadoramente a sessão, com diagnóstico sem conteúdo.
Mensagens observadas durante envio ficam retidas até conhecer o ID; encerrar normalmente drena
essas intervenções antes de remover o observador. Queda abrupta antes do commit continua sendo risco.

Durante a janela, guardar metadados de recepção e opt-out, sem responder (inclusive MENU e confirmação
de preferência), consultar IA/ferramentas ou preencher pedido. Preservar pedido e escolha pendente de
retomada. Não importar o texto enviado pela equipe. Após dez minutos, responder só a uma entrada nova;
mensagens antigas da janela e saídas anteriores não são retomadas. Confirmação nova de preferência
após a janela continua disponível. Não há mensagem automática de expiração nem liberação de Assumir,
edição/aprovação ou supressão permanentes. Status visual de Assumir não é um cronômetro dessa pausa.
