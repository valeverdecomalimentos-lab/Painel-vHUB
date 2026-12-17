# Pedidos assistidos, IA e cozinha

Incremento do [ADR-0042](../decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md):
combinações explícitas podem chegar na mesma mensagem, por exemplo uma bisteca com batata e
um peixe com aipim. O pedido mantém linhas, quantidades, saladas e observações individuais.
As perguntas identificam a quentinha em montagem; a IA recebe somente essa linha e o contexto
público permitido. Resultado local com várias combinações não é reduzido a uma linha pela IA.
Pedido local de esclarecimento também prevalece sobre uma interpretação parcial. Prefixos de
negação, condição ou significado não reconhecido não são descartados para criar escolhas positivas.

Um grupo de duas unidades pode ser separado quando as quantidades e escolhas estão explícitas;
“uma delas sem feijão” exige esclarecer qual. Restrições alimentares sensíveis continuam com a
equipe. Dúvidas sobre composição/opções usam a publicação vigente, sem afirmar estoque ou preço.
Uma associação não resolvida fica em `esclarecimentoPendente`, persiste no reinício e impede
recebimento/produção automática. Responder só entrega, retirada ou pagamento não resolve essa
pendência. Combinações explicitamente resolvidas podem removê-la; o literal anterior é preservado.
Enquanto houver pendência, o pedido fica em Conferência e suas escolhas anteriores permanecem.
“Não entendi” recebe ajuda contextual. Três entradas sem avanço encaminham para conferência,
preservando escolhas; avanço compreendido zera o contador e dúvidas legítimas não o consomem.

Após recebimento, “novo pedido” abre outro identificador e preserva o anterior. Um pedido
reconhecido em outro dia também pode abrir novo contexto com publicação vigente. Acréscimos
continuam no pedido recebido. Pausas humanas e supressão não são liberadas por esses comandos.

Incremento do [ADR-0039](../decisions/0039-pedido-natural-incremental-e-pagamento-na-retirada.md):
mensagem agrupada ou fragmentada acumula campos verificáveis. Saudação com pergunta de cardápio
envia a publicação diretamente; pedido reconhecido pode começar sem menu/setor. Quantidade explícita
antes do prato persiste e é consumida na seleção. “Sem vinagrete” é observação, não Sem Salada.
Endereço e PIX fora da ordem são locais; rua parcial pede número/bairro. Nenhum endereço vai à IA.
Recusa do modelo não bloqueia mensagem compreendida pelo parser local. Campos ausentes continuam
no roteiro, sem apagar anteriores ou inventar unidade/modalidade. Confirmação curta precede a pergunta.

Novos pedidos QT capturam `pagamentoNaRetirada`: retirada com itens completos recebe a prévia sem
perguntar pagamento/troco. Resumo/comanda dizem que será combinado na loja; preferência já informada
é preservada. Entrega exige os dados necessários. Histórico sem campo e hortifruti conservam regras.
Pedir cardápio durante montagem ou depois de recebido não altera o pedido nem anexa solicitação.
Números, como “opção 1”, permanecem escolhas da etapa. Conversas já pausadas exigem a retomada existente.

- **Dono:** atendimento de pedidos
- **Decisões:** [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md) e
  [ADR-0020](../decisions/0020-identificacao-e-gestao-humana-pedidos.md) e
  [ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md) e
  [ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md) e
  [ADR-0025](../decisions/0025-hortifruti-simplificado-sem-ia.md) e
  [ADR-0026](../decisions/0026-pedido-livre-hortifruti-e-menos-perguntas.md) e
  [ADR-0027](../decisions/0027-ia-tradutora-de-pedidos.md)
- **Estado:** montagem contextual, IA opcional, edição humana, conclusão e histórico persistidos

Complemento de 2026-10-17:
[ADR-0032](../decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md) permite liberar
impressão manual de rascunho com conteúdo e aproveitar escolhas agrupadas, inclusive modalidade
e pagamento. A confirmação final do cliente continua no roteiro, mas não impede a liberação humana.

## Operação

O ADR-0042 refina a separação do [ADR-0037](../decisions/0037-cozinha-apos-montagem-e-varias-quentinhas.md):
**Cozinha** é a visão inicial dos pedidos prontos ou aprovados. **Conferência** reúne dúvidas,
observações, solicitações livres e hortifruti ainda não aprovados. **Rascunhos** reúne montagem
sem pendência de conferência; **Histórico** mostra encerrados/cancelados. Os filtros por loja
precedem limite e paginação. A aprovação humana permite encaminhar à cozinha conservando notas.
Imprimir fica em destaque quando permitido; edição, prévia e encerramento ficam em **Mais ações**.
A linha do tempo não aparece na tela; o histórico durável permanece disponível.

Cada item representa unidades iguais daquela combinação. É possível informar várias combinações
explícitas juntas ou continuar usando **MAIS**, inclusive para repetir o prato com acompanhamentos
diferentes. A modalidade/endereço já declarados são preservados. Os limites continuam sendo oito
itens e cinquenta unidades por item; excesso ou associação incerta não permite inventar escolhas.

### Impressão automática por loja

Ativar em **Configurações → Perfil da loja**, depois de salvar uma impressora. Perfis anteriores
continuam manuais. Somente a transição de um novo pedido restaurante QT para recebido, completo
e sem conferência pendente pode disparar a impressão; não há varredura/replay de pedidos antigos.
Observações individuais/gerais, solicitações, liberação manual ou `requerAtendente` bloqueiam o
caminho automático. Pedidos com falha ou dúvida ficam disponíveis para ação explícita da equipe.

Manual e automático compartilham reserva e revisão. A política, a loja, o nome da impressora e
a revisão são reconferidos antes do spool. Tentativa prévia, impressão interrompida ou resultado
indeterminado não são repetidos automaticamente. Auditoria identifica `automacao_local`.
O aviso de produção reutiliza a saída durável; o caminho automático o envia na operação corrente
da fila, evitando aguardar uma tarefa enfileirada atrás de si. Aceite do Windows não comprova
saída física no papel; o piloto na impressora continua necessário.

Atualização de 2026-10-20, [ADR-0036](../decisions/0036-previa-recebida-producao-e-operacao-compacta.md):
no restaurante, a montagem completa envia a notinha com **Pedido recebido e confirmado** e a continuação
diária; não há confirmação numérica adicional. O pedido fica **Recebido · pronto para imprimir**.
Correções e bebidas digitadas são solicitações literais destacadas na comanda, sujeitas à conferência
da equipe. A primeira impressão aceita pelo Windows registra produção e avisa o cliente uma única vez.
Rascunho, cancelamento ou falha de impressão não enviam esse aviso. Mensagens posteriores ao início
da impressão ficam separadas; restrições/cancelamentos/mensagens não processáveis exigem atendente
antes de outra impressão. As etapas antigas descritas abaixo permanecem como referência dos registros
anteriores; o roteiro atual do restaurante é governado por esse complemento.

O editor agora mostra cartões compactos e ativos primeiro, preservando a ordem salva no WhatsApp.
Abra um cartão para editar o prato em janela; feche e publique para aplicar. A sequência de edição é
data, mensagem/imagem, pratos e continuação. Clientes com celular válido têm prioridade visual e o
perfil completo abre em janela com endereço importado. Novos pedidos/solicitações exibem alerta genérico
do Windows e piscam o ícone do programa, sem dados pessoais na notificação.

1. Publicar cardápio de hoje em **Cardápio**, com cada guarnição/salada em campo independente.
   Orientações internas para a IA ficam em **Configurações → Inteligência artificial**; não fazem
   parte da publicação nem são enviadas diretamente ao cliente.
   **Adicionar alternativa** permite terceira opção ou outras; **Separar alternativas agrupadas**
   exige ação explícita e conferência antes de republicar. Nomes compostos podem permanecer juntos.
2. Cliente recebe menu: 1/cardápio inicia restaurante; 2/delivery pergunta **Restaurante** ou
   **Hortifruti e produtos**. O próximo número pertence à etapa/setor, não ao menu global.
3. No restaurante, coletar unidades, formato QT/EX/RF ou intenção de formato, guarnição se incluída e salada.
   Em seguida, perguntar modalidade, endereço de entrega se necessário e pagamento, sem pergunta opcional
   de observação. Observações podem ser escritas na modalidade ou no resumo; MAIS antes da modalidade abre novo item.
4. No restaurante, mostrar resumo íntegro, inclusive “sem feijão”/“feijão separado”. CONFIRMAR encaminha à loja,
   anexa somente então a continuação diária opcional configurada no Cardápio e mantém a revisão humana.
   CORRIGIR/ATENDENTE interrompem automação. RESUMO permite conferir escolhas sem mudar etapa. A continuação
   é texto ao cliente para oferta ou recado, não adiciona item, valor, disponibilidade, impressão ou preparo.
   No hortifruti, seguir o roteiro curto descrito abaixo; pagamento válido encaminha o resumo.
5. Em **Atendimento → Pedidos e cozinha**, conferir com cliente, validar preço/disponibilidade e
   aprovar. **Visualizar comanda antes de imprimir** mostra o documento salvo; uma segunda
   conferência explícita libera **Imprimir comanda**, pela impressora salva ou diálogo Windows
   conforme [ADR-0029](../decisions/0029-impressora-salva-por-loja.md).
6. Após terminar o atendimento, **Concluir pedido** e confirmar. Ele sai de **Em aberto** para
   **Concluídos**, sem apagar o conteúdo. Cancelados aparecem nessa aba com rótulo distinto.
   Ao concluir ou **Cancelar rascunho**, a confirmação permite marcar **Encerrar atendimento e
   retomar o bot deste cliente**, somente quando existe pausa humana nesse contato.
7. Para corrigir um pedido aberto, **Editar pedido**, ajustar escolhas/quantidades/observações,
   modalidade/endereço/forma de pagamento escolhida, informar motivo e confirmar a conferência com o cliente. Salvar suspende o
   bot nessa conversa e devolve o pedido à revisão humana, mesmo se já estava aprovado.

```mermaid
flowchart LR
  Menu -->|1: cardápio| Montagem[Montagem de refeição]
  Menu -->|2: delivery| Setor{Restaurante ou hortifruti?}
  Setor -->|Restaurante| Montagem
  Setor -->|Hortifruti| Lista[Pedido no texto original do cliente]
  Lista --> Modalidade
  Montagem --> Modalidade[Modalidade]
  Modalidade --> Endereco{Entrega?}
  Endereco -->|Não| Pagamento[Escolha PIX/débito/crédito/dinheiro]
  Endereco -->|Sim| Consulta{Endereço cadastrado verificado e vigente?}
  Consulta -->|Sim| Pagamento
  Consulta -->|Não| Pergunta[Perguntar endereço ao cliente]
  Pergunta --> Pagamento
  Pagamento --> Tipo{Hortifruti?}
  Tipo -->|Sim: campos completos| Revisao
  Tipo -->|Não| Resumo[Resumo e confirmação do cliente]
  Resumo --> Revisao[Revisão humana]
  Revisao --> Aprovado[Pedido aprovado]
  Aprovado --> Previa[Prévia da mesma comanda]
  Previa --> Impressao[Impressão manual]
  Aprovado --> Concluido[Conclusão humana e histórico]
  Aprovado --> Edicao[Edição humana: nova revisão]
  Edicao --> Revisao
  Montagem --> Humano[Dúvida ou restrição: atendente]
  Montagem -->|Liberação manual com pendências conferidas| Aprovado
```

Pedidos e observações sobrevivem ao reinício. Cada revisão pertence à loja e contato da entrada;
mudanças stale são recusadas. Não há produção automática, cobrança, reserva de estoque ou gravação no PDV.
MENU encerra o rascunho não confirmado e preserva o registro. Retomada após atendimento humano abre
menu na próxima entrada; pedido já confirmado segue em revisão, sem duplicação ou aprovação implícita.
Aprovação não envia confirmação WhatsApp automaticamente: o atendente continua responsável por ela.

## Liberação manual de pedido incompleto

Complemento do [ADR-0034](../decisions/0034-atualizacao-automatica-consumer-e-rascunho.md): rascunho
com conteúdo também pode ser pré-visualizado e impresso diretamente. A via diz **RASCUNHO** e mantém
campos ausentes visíveis; não aprova pedido, pausa conversa ou envia mensagem. Cancelar e concluir
usam um botão final explícito, sem checkbox e sem retomar bot. A confirmação de edição humana
permanece, porque altera o pedido salvo.

Em **Atendimento → Pedidos e cozinha**, qualquer rascunho com prato escolhido ou lista de hortifruti
recebida pode ser conferido pela equipe. Clicar **Liberar impressão manual** confirma essa decisão
direta. Quantidade, formato, guarnição, salada, modalidade, endereço e pagamento
podem permanecer pendentes, sem valores presumidos. Rascunho vazio não pode ser liberado.

A liberação aprova pela loja, grava `liberadoManualmente: true`, registra a origem do operador e
pausa o bot atomicamente, preservando preferências e invalidando saídas reativas pendentes. Não
afirma confirmação final do cliente nem envia mensagem. Conferir a comanda e a fila para imprimir,
ou usar a prévia e sua confirmação de impressão. A via destaca a liberação humana e os campos não
informados; modalidade ausente nunca vira entrega e quantidade ausente não vira 1.

Revisão, loja, publicação vigente/snapshot, encerramento e envio/impressão em andamento continuam
protegidos. Edição permite preservar faltantes, remove a liberação anterior e exige nova decisão.
Histórico, reinício e rollback conservam a origem humana. Não usar versão antiga após gravar esse
novo tipo de aprovado incompleto; não reescrever pedidos anteriores.

Cliente pode escrever várias escolhas numa mensagem, inclusive **2 QT de frango, aipim, verde,
retirada, PIX**, ou informar modalidade/pagamento antes dos acompanhamentos. O fluxo local aproveita
apenas escolhas identificáveis e pergunta só o que falta, sem confirmar nem preencher padrão.
IA habilitada pode propor os mesmos campos, com trechos literais e domínio validador; limites e
fallback permanecem. Negação, incerteza ou conflito como **não tenho PIX**, **talvez retirada** ou
**PIX ou dinheiro** não escolhem preferência. Endereço e dados financeiros/PII ficam fora da IA.

```mermaid
flowchart LR
  Rascunho --> Conteudo{Possui prato ou lista?}
  Conteudo -->|Não| Coletar[Continuar montagem]
  Conteudo -->|Sim| Conferir[Equipe confere escolhas e pendências]
  Conferir --> Liberar[Liberação manual auditada e pausa do bot]
  Liberar --> Previa[Prévia da revisão salva]
  Previa --> Imprimir[Impressão manual com conferência]
```

## Exibição dos pratos ativos

Correção de 2026-10-16: a lista usa somente os slots publicados para o dia, na ordem salva, com
números consecutivos a partir de 1. Slot desmarcado não ocupa número nem aceita seleção; não
confundir o número do slot no editor com a opção apresentada no WhatsApp.

A orientação de pedido entra no limite do texto antes de decidir a apresentação. Se a descrição
completa não couber na legenda de 1024 caracteres, mostrar nomes/números dos pratos ativos, sem
acompanhamentos. Se necessário, usar título curto no lugar da legenda personalizada, preservada
na configuração. Se nem todos os nomes couberem, responder uma única vez em texto, até 4096
caracteres, com a lista completa e sem imagem nessa resposta. Não truncar pratos nem substituir
a lista por frase genérica. As escolhas de guarnição/salada continuam nas etapas correspondentes.
Validade diária, idempotência e confirmação humana permanecem obrigatórias.

Ensaio após reabrir: publicar alguns slots intercalados, enviar MENU → 1, conferir lista sem os
desmarcados e escolher uma opção. O prato anotado deve ser o daquele número apresentado, sem usar
o índice do editor. Legenda longa não pode esconder nomes. Conferir sem enviar testes a terceiros.

## Retorno após interromper o pedido

O [ADR-0024](../decisions/0024-retomada-segura-rascunho-abandonado.md) protege rascunhos em todas
as 14 etapas. **OI/OLÁ** ou retorno após expiração da conversa oferecem **1 — Continuar**,
**2 — Recomeçar**, **3 — Atendente**, também por texto. Saudação e tempo não cancelam o rascunho.
A escolha pendente sobrevive ao reinício e pertence ao mesmo pedido/revisão, loja e contato.

**Continuar** reapresenta a etapa e conserva os campos/observações; registra atividade em nova
revisão, mas seu número não preenche quantidade, prato, guarnição, setor ou confirmação final.
Na escolha de prato, reapresenta nomes/números publicados. Conferir data e snapshot dos pratos
antes de retomar; publicação alterada/vencida/vazia exige pessoa, sem adaptar escolhas sozinho.
Hortifruti/setor indefinido não dependem do cardápio de refeições.

**Recomeçar** cancela somente aquele rascunho e abre menu, preservando histórico. **Atendente**
mantém o rascunho e chama a loja. MENU/INÍCIO explícitos conservam o reinício autorizado. Escolha
inválida ou revisão divergente pede a decisão novamente, sem interpretar 1 como confirmação.
Assumir/editar não são destravados por essa escolha; nesses estados, MENU continua disponível.

Restrição alimentar prevalece sobre retomada: anotação local dentro do limite, preservação das
notas anteriores, espera protegida e pessoa, sem consultar IA/Consumer. Endereço Consumer não é
republicado pela retomada da confirmação; RESUMO usa a reconferência existente de origem/sessão.
IA/endereço/catálogo ficam bloqueados enquanto é escolhida a retomada, sem consumir cotas.

Retomada não finaliza: restaurante exige sua confirmação final; hortifruti segue os campos do roteiro
curto abaixo. Sem aprovação humana, nada autoriza produção/impressão.
Não existe novo lembrete de abandono: ajuda de cinco minutos continua exclusiva da espera humana
autorizada. Retenção do rascunho permanece 30 dias; retorno não promete conservação indefinida.

## Encerramento do pedido

Em **Atendimento → Pedidos e cozinha**, abrir conclusão/cancelamento e acionar o botão final da
operação. A revisão corrente e os gates operacionais continuam reconferidos. A ação preserva o
histórico e não envia mensagem, imprime, confirma entrega/pagamento, libera campanha ou habilita IA.
Não há checkbox nem retomada automática do bot nessa tela. Para retomar uma conversa, usar
**Atendimento → Conversas e retomada** individualmente ou o cliente enviar **MENU**, conforme
ADR-0023. Pedidos já encerrados continuam somente leitura.

## Menos perguntas, sem adivinhar escolhas

Quantidade e formato podem vir juntos: **1 QT**, **1 EX**, **1 RF** ou **1qt**. Formato já informado
não é perguntado de novo: depois de **Quentinha**, perguntar somente a quantidade. No contexto QT,
**uma pessoa** conserva o número declarado e o texto original para conferência; não converter pessoas
em quantidade de EX/RF, nem preencher quantidade ausente. Por padrão, perguntar
**Guarnição** e depois **Salada**, cada opção numa linha, números/títulos/comandos destacados com
marcação nativa do WhatsApp (`*texto*`) e espaço entre blocos. Aceitar o número, nome ou solicitação
curta (**quero batata**, **verde**, **quero retirada**, **quero PIX**), conforme a etapa.
Respostas diretas de prato/guarnição/salada/formato e quantidade numérica com formato não dependem
de IA nem consomem chamadas; linguagem natural mais complexa
continua na porta opcional governada. Formatação WhatsApp não altera os dados nem a comanda impressa.

O bot só pergunta os campos ausentes. **Batata** prioriza o prefixo único **Batata frita**, mesmo
existindo **Purê de Batata**; **Verde** pode resolver **Salada Verde** pelo trecho significativo único.
Duplicidade como **Batata frita/Batata cozida** pede escolha novamente sem pausar o atendimento.
Texto de preparo/nome do prato não preenche guarnição incidental; opções agrupadas com ou/e/vírgula
não fornecem escolha parcial. Nome completo ou número de uma opção composta permanecem explícitos.
O parser e a evidência da IA usam o mesmo critério; não relaxar negação, restrição ou ambiguidade.

Cliente ainda pode enviar duas escolhas explícitas (**Aipim e Verde**) ou **G2 S1** quando essas
opções existirem, sem a instrução obrigar a aprender esse atalho. Teclado numérico também serve para
continuar/adicionar prato, modalidade, pagamento e confirmação; os comandos por texto permanecem.
**1 - Entrega** e escrever **entrega** reusam a mesma consulta de endereço, com os gates já descritos.

Uma frase com prato, quantidade, formato e escolhas explícitas pode preencher esses campos numa
única revisão, mesmo sem IA. Texto não consumido (bebida extra, embalagem ou horário) é conservado
como observação original local, nunca confirmado pelo parser. Mais de uma quantidade/formato,
negação coordenada ou detalhe que exceda o limite exige conferência humana, sem preenchimento parcial.
Depois da salada, seguir diretamente à modalidade. Observações opcionais não bloqueiam o roteiro;
**sem observações**, **nada**, **vazio** ou entrada vazia não confirmam nem viram nota de preparo.
**MAIS** antes da modalidade abre outro prato. Pagamento leva ao resumo; restaurante ainda exige
**CONFIRMAR** explícito. Rascunhos nas antigas etapas de observação continuam compatíveis.
Áudio/imagem não interpretados pedem texto ou atendente, sem avançar por observação vazia.
**FINALIZAR** após escolhas completas não apaga observações. Alergia/intolerância exige atendente
inclusive antes de escolher setor; notas anteriores não são sobrescritas se a nova anotação exceder o limite.

O menu ensina o uso do teclado numérico e aceita solicitação curta como **quero o cardápio** ou
**quero fazer um pedido**. Aviso da legenda longa não pede 2/delivery depois de iniciar rascunho:
esse número já identifica o segundo prato. **MENU** encerra o rascunho; **ATENDENTE** chama a loja.
Conversas suspensas podem usar MENU explícito do cliente ou retomada humana individual; atualizar
código/reconectar não as libera automaticamente nem apaga o rascunho.

## Hortifruti e produtos

Não exige cardápio de refeições publicado. Cliente escreve do seu jeito, em uma mensagem ou várias
linhas: **6 bananas repolho pequeno 6 laranjas salsa** é guardado literalmente, sem exigir separadores,
quantidade ou unidade em cada linha. Formato **Banana: 2 kg** também é aceito. A lista acumula produtos antes da modalidade;
reenviar uma linha já anotada não duplica a quantidade. **MAIS** volta à lista; **LISTA:** seguido
da lista completa substitui explicitamente o rascunho, inclusive na etapa de modalidade.
Até 30 linhas/2000 caracteres de texto descritivo; comandos isolados, números, unidade sem produto,
controles inválidos ou texto vazio não são lista. Não inferir unidade/quantidade do nome, somar compras,
calcular preço ou tratar anotação como disponibilidade/reserva confirmada. A loja completa o que faltar
com o cliente antes da aprovação. Duplicação parcial não apaga produtos novos nem soma quantidades.

O [ADR-0026](../decisions/0026-pedido-livre-hortifruti-e-menos-perguntas.md) conserva pedido recebido
antes do menu/setor em `solicitacaoInicial`, campo JSON opcional local, sem migration de tabela.
Após escolher hortifruti, aproveitar o texto sem pedir que seja digitado novamente. Falha de formato/limite
não apaga esse campo nem a lista anterior; reinício preserva ambos. No restaurante, a solicitação inicial
permanece para conferência no resumo/comanda, sem prometer que todos os campos tenham sido interpretados.
O campo não vai à IA e segue retenção do rascunho/pedido; comandos explícitos e financeiro mantêm prioridade.
Rascunho antigo retido por falta de unidade aceita modalidade ou **FINALIZAR** depois do texto descritivo,
sem reescrever registros ao atualizar nem finalizar por saudação/retomada.

**Tem banana?** consulta nomes do catálogo local Consumer vigente, também sem chave de IA.
Resposta distingue registro habitual de estoque hoje; ausente no cadastro não significa em falta.
Fonte inválida/erro pede conferência, sem fabricar produtos. Consulta reconfere pedido/revisão e
preserva a lista; corrida com intervenção humana não divulga o resultado antigo. Diagnóstico contém
somente `CONSULTA_PRODUTO_INDISPONIVEL`. A IA de refeições não recebe a lista/banco para inventar preços.

O [ADR-0025](../decisions/0025-hortifruti-simplificado-sem-ia.md) encurta o roteiro:
**lista → entrega ou retirada → endereço, se necessário → pagamento → resumo encaminhado à loja**.
Modelo inicial: **Produtos do hortifruti**, orientação para escrever do seu jeito, exemplo
2 kg de banana e 1 abacaxi, aviso de conferência de produtos/quantidades/estoque/preço, **LISTA:** e **ATENDENTE**.
Não convida a perguntar ao bot. Modalidade apresenta **1 — Entrega** e **2 — Retirada na loja**;
aceita número ou texto. Retirada não pergunta nem conserva endereço Consumer anterior.

Depois de texto descritivo, modalidade, endereço quando entrega e forma válida, encaminhar diretamente
à revisão humana e mostrar o resumo inteiro. Não pedir observação geral nem CONFIRMAR adicional.
Pagamento avisa previamente que sua escolha encaminha o pedido; não confirma recebimento de valor.
Não afirmar compra aprovada, disponibilidade, orçamento ou entrega garantidos. Pedido incompleto
permanece rascunho. Observações locais já anotadas ficam no resumo. **LISTA:** corrige explicitamente
em qualquer etapa de rascunho, volta à modalidade e não modifica pedido já encaminhado.

No hortifruti, espera e agradecimento recebem orientação local sem IA. Dúvida informativa explícita
pode selecionar fatos públicos conforme o ADR-0038, sem sugerir refeições. Organização literal
opcional tem o limite do ADR-0027; lista já compreendida localmente não consome IA nem consulta
de catálogo. Consulta de catálogo acima continua determinística.
OI/retomada nunca usa o número Continuar como forma de pagamento.

Endereço verificado aparece antes de pedir pagamento, com proteção de origem/sessão na outbox.
Reconferir a fonte na finalização: se ficar indisponível, pedir endereço; se mudar, mostrar novo
resumo e exigir conferência explícita antes de encaminhar. Rascunho anterior já em observação ou
CONFIRMAR conserva essa etapa; atualização não finaliza nem reescreve seu conteúdo.

Aprovação humana continua obrigatória antes da prévia/impressão manual existente. Não imprimir
automaticamente ao receber pagamento. O operador edita **Lista de produtos do hortifruti**, sem converter
o setor nem contornar validação de refeições. Comanda própria preserva uma linha por produto.
**CARDÁPIO** durante esse pedido orienta MENU para trocar de setor, sem misturar nem apagar a lista.

## Identificação e gestão humana

Conversas suspensas, pedidos e comanda mostram nome Consumer por vínculo único do telefone da loja;
sem nome, mostram o telefone exato observado/verificado no WhatsApp. Excluídos, nomes genéricos e
vínculos ambíguos não fornecem nome. Telefone de recados não identifica o próprio cliente.
Firebase não tem integração neste projeto; não se consulta uma fonte remota implicitamente.

LID é chave interna, nunca telefone. Associação mínima é capturada após nova entrada da sessão
atual, sem atrasar a primeira resposta. LIDs antigos sem associação podem exigir nova mensagem
do cliente na compilação atual; se o WhatsApp não fornecer telefone verificável, a tela mostra
**Contato sem telefone verificado**. Não inventar número ou associar por nome de exibição.
Essa identificação é administrativa: financeiro continua exigindo verificação fresca da sessão,
vínculo único e backup vigente. O cache de rótulos não concede acesso financeiro nem vai à IA.

Pedido aprovado permanece aberto até conclusão explícita, sem significar pagamento ou entrega
comprovados. A lista filtra antes do limite de 100 registros e permite **Carregar mais pedidos**;
na paginação, atualização automática pausa e **Atualizar pedidos** volta à primeira página.
Encerrados são somente leitura; não há exclusão ou reabertura automática.

Edição aceita itens de refeição ou a lista do hortifruti conforme o setor, até os limites abaixo.
Permite retirar/adicionar itens e escolher pratos do catálogo diário vigente ou snapshots já
presentes. Versões distintas do mesmo prato não são trocadas silenciosamente: a versão anterior
fica identificada. A forma de pagamento escolhida é editável; preço, saldo, recebimento, telefone
e Consumer não são editáveis nesse formulário.
Para refeições, mudança de cardápio/data continua impedindo aprovação sem conferência da oferta vigente; não se
renova a publicação para aprovar um pedido antigo. Rascunho incompleto precisa ser completado.

Revisão concorrente, outro pedido ativo do contato, impressão ou envio em andamento recusam a
edição, preservando os dados. Na mesma transação, respostas reativas ainda pendentes são marcadas
como substituídas pelo atendimento humano; confirmações de preferência são preservadas. Não se
interrompe mensagem já enviada nem se faz retry. Preferências/supressão não são removidas.
Se já houve impressão, avisar a cozinha e conferir a fila antes de produzir uma via corrigida.

**Linha do tempo do pedido** mostra ação, origem, instante, motivo e conteúdo de cada revisão,
permitindo comparar antes/depois. Registros anteriores ao incremento mostram somente o snapshot
existente, sem eventos passados inventados. A interface consulta as últimas 200 revisões; anteriores
permanecem no banco durante a retenção do pedido. Concluir não cria mensagem, cobrança ou impressão.

## Endereço, pagamento e comanda

Ao escolher entrega, endereço Consumer é consultado somente por telefone próprio verificado na
sessão atual, com vínculo único da loja e origem de até 48 horas. Não basta nome, LID ou cache
administrativo. Campos ausentes na projeção antiga exigem **reimportar** a cópia autorizada; a
importação agora inclui endereço/número/bairro/complemento/cidade/UF/CEP/referência. Ausência,
ambiguidade, erro ou vencimento pergunta o endereço, sem bloquear o restante do pedido.

Consulta é local e externa à transação; pedido/revisão são reconferidos antes de aplicar. Endereço
cadastrado aparece no resumo para o cliente conferir; para mudar, **ATENDENTE**/**CORRIGIR**.
Troca de sessão exige nova verificação. Fonte indisponível antes da confirmação volta à pergunta;
endereço alterado entre resumo e confirmação exige nova conferência. Saída que publica endereço
cadastrado fica vinculada à sessão e validade da origem; aviso genérico sem PII não herda origem
vencida. Falhas registram somente `ENDERECO_PEDIDO_INDISPONIVEL`, sem conteúdo/telefone/erro bruto.

Bot pergunta **1 - PIX; 2 - DÉBITO; 3 - CRÉDITO; 4 - DINHEIRO**. A escolha fica no pedido, resumo,
edição e histórico após reinício, sem gerar cobrança, confirmação de recebimento ou baixa Consumer.
Não coleta dados de cartão, chave PIX ou comprovante. Novos pedidos não confirmam sem escolha;
pedidos anteriores continuam legíveis e exibem **Não informada**, sem opção inventada.

Comanda usa cabeçalho/logo menores, nome e WhatsApp verificado, sem código interno de pedido/conversa.
Cada prato separa **Prato**, **Acompanhamento**, **Guarnição**, **Salada**, quantidade e formato;
observações do item e gerais usam caixas **ATENÇÃO** com borda/negrito para impressora térmica.
Modalidade, endereço de entrega e forma escolhida aparecem ao final. A prévia usa o mesmo HTML da
impressão, com CSP restrita e frame sandboxado, somente para revisão aprovada atual não concluída.
Visualizar não imprime nem envia. A **Prévia do cardápio** permanece outro documento, não uma comanda.

## IA configurável

Em **Configurações → Inteligência artificial**, cadastrar a chave somente no cofre. Para Gemini,
clicar em **Atualizar modelos Gemini**, escolher um modelo, definir contexto/limites e salvar.
Usar **Testar IA com pedido sintético**; após sucesso, habilitar **Usar IA nos pedidos** e salvar
novamente. Alterações não salvas bloqueiam o teste para não testar um modelo diferente do exibido.
Somente a chave cadastrada não habilita chamadas. Não colocar dados de clientes/segredos no contexto.

A lista vem de `models.list` da conta, filtrada para geração de texto; não há lista fixa que envelheça.
Atualizar não gera texto, não envia WhatsApp e não escolhe/habilita modelo automaticamente. Presença
no catálogo não garante acesso à geração, cota ou saída estruturada: o teste confere uma chamada.
O modo manual aceita identificador `gemini-…`, nunca a chave de API. Configuração antiga com chave
no campo modelo é ocultada e desabilitada em memória, sem reescrever o banco; selecionar e salvar
explicitamente substitui esse valor. Corrigir antes de exportar configuração. Não houve rotação ou
remoção automática de credenciais.

Falhas de autenticação, modelo inexistente, cota, tempo, bloqueio e resposta incompleta/inválida
têm diagnóstico específico e sanitizado, sem corpo/erro bruto do Google. Não há retry ou troca de
modelo silenciosa. O pedido continua por etapas. A geração usa pensamento mínimo conforme a série
Gemini e descarta partes internas de pensamento; os limites de tempo/tokens permanecem configuráveis.

Ensaio real autorizado em 2026-10-11, somente com pedido sintético: catálogo HTTP 200 e resposta
estruturada válida com `gemini-3.5-flash-lite`, timeout de 8000 ms e 1024 tokens. Na mesma conta,
`gemini-2.5-flash` retornou 404 apesar de constar no catálogo e `gemini-3.8-flash` excedeu 8000 ms.
Essas evidências não garantem disponibilidade futura ou de outras contas/modelos. Não houve envio
WhatsApp, impressão, exposição de chave ou uso de dados de clientes no ensaio.

Gemini permanece o padrão. Para IA local futura, selecionar **Local** e informar modelo baixado e
base `/v1` no computador: Ollama `http://127.0.0.1:11434/v1`, LM Studio
`http://127.0.0.1:1234/v1`, ou serviço equivalente compatível com Chat Completions/JSON Schema.
Servidor/modelo precisam estar em execução e aceitar saída estruturada. Chave Gemini não é enviada
ao servidor local, e falha não migra para a nuvem. Não há instalação/download automático.
Usar modo offline e sem encaminhamento cloud no servidor; restringir URL a loopback não controla
o comportamento interno de um processo externo. As mesmas regras e limites de pedido continuam valendo.

A IA extrai escolhas em linguagem natural com evidência literal, usando cardápio e estado atual.
Ex.: “Quero duas quentinhas de Bisteca Suína com aipim e salada verde, feijão separado”. O domínio
valida nomes e quantidade, conserva observação original e pergunta o que falta. Não há redação livre
de fatos comerciais, acesso ao financeiro ou confirmação pelo modelo.

O [ADR-0038](../decisions/0038-ia-em-duvidas-e-pedidos-sem-duplicacao.md) permite erro próximo de uma
única opção publicada de guarnição/salada e preserva o original integral para conferir substituições.
Encontrar somente pagamento/modalidade não impede tentar interpretar o restante da mensagem.
Quantidade ausente nunca vira uma unidade. SEM TROCO afirmativo é aplicado localmente; mensagem
com troco e número, condição, dúvida ou negação fica fora da IA e pede declaração no roteiro local.

Dúvidas informativas preservam o rascunho e retomam a pergunta da etapa. A IA seleciona IDs de fatos
públicos existentes: nome, horário, endereço/contato da loja, publicação vigente e roteiro por setor.
O aplicativo monta o texto cadastrado e pede atendente para conferências adicionais. IDs desconhecidos
e texto factual livre não são aceitos. Tópicos reconhecidos também recebem resposta local sem IA.
Perfil público participa da assinatura e revalidação até o envio. Endereço do cliente, telefone,
histórico financeiro e banco Consumer não entram nesse contexto; o vínculo continua no programa.

Mensagem com PII, termo desconhecido ou dúvida não interpretável fica no fluxo local. Alergia,
intolerância, glúten/lactose e pedidos de adequação exigem pessoa; a anotação é preservada localmente.
Em falha de rede/schema/teto, perguntas por etapas continuam disponíveis. Handoff suspende a
montagem; ADR-0023 permite MENU e ajuda contextual após espera, sem modificar pedido confirmado.
Chamada é feita fora da transação, com reserva e revisão reconferidas.

### Continuidade sem perder o pedido

O [ADR-0023](../decisions/0023-reinicio-menu-e-continuidade-ia.md) conserva histórico durante MENU
e marca aprovação/edição como atendimento humano, invalidando ajuda automática pendente.
Só rascunho é cancelado no reinício. Pedido aguardando revisão continua ativo: MENU não cria um
segundo rascunho sobre ele; conferir/encerrar o existente antes de outro. Geração e sequência de
chegada impedem aplicar IA anterior a outra entrada/intervenção. Etapas usam horário local;
timestamp do WhatsApp continua como evidência.

| Limite                        | Padrão           | Faixa configurável |
| ----------------------------- | ---------------- | ------------------ |
| Timeout                       | 8000 ms          | 1000–15000 ms      |
| Tokens de saída               | 1024             | 256–2048           |
| Tentativas por pedido         | 12               | 1–30               |
| Tentativas por dia/instalação | 200              | 1–5000             |
| Contexto enviado              | 12000 caracteres | 2000–16000         |

Teste sintético não envia WhatsApp nem imprime; pode consumir créditos e conta nos tetos. Reserva
conta tentativa, não mede custo monetário real. Telefone/endereço do cliente, dados Consumer e
conversa integral não vão ao provider. Resumo estruturado local não é memória geral de conversação.

## Tradução opcional e linguagem ao cliente

O ADR-0027 mantém o roteiro mecânico e admite IA como tradutora, nunca como fonte de fatos.
Refeições aceitam propostas somente para pratos/opções publicados e QT/EX/RF com evidência
literal delimitada; fragmento incidental em outra palavra não comprova formato. Perguntar apenas
campos ausentes, sem retirar a confirmação final do restaurante ou aprovação comercial da loja.

No hortifruti, guardar texto original como fonte canônica e apresentação opcional separada.
Organização validada da IA preserva limites de cláusulas já explícitos por ponto e vírgula/quebra de linha,
ordem, todos os termos, números, unidades, negações e pontuação. Só espaços/caixa/layout comprováveis;
não dividir lista corrida adivinhando a relação entre quantidade e produto. Texto livre ambíguo
continua aceito literalmente e segue modalidade/endereço necessário/pagamento, sem correção obrigatória.
Resposta e comanda usam uma única versão: apresentação validada ou original. Solicitação inicial
do hortifruti não é reimpressa como segunda lista. Original continua persistido; edição invalida
organização anterior. Sem IA, falha ou resultado inválido, não normalizar a lista automaticamente.

IA só atua habilitada, com catálogo local vigente suficiente para minimizar os termos conhecidos.
Até oito termos de consulta local; não enviar catálogo/banco, identidade, telefone, endereço, financeiro,
conversa integral, mídia ou instruções médicas. Termo desconhecido, catálogo vencido/ausente, erro,
schema/organização inválidos ou teto mantêm fluxo literal. Mesmas cotas/cofre/provider; chamada fora
da transação e revisão/configuração/pausa reconferidas antes de aplicar. Dúvidas explícitas seguem
o seletor limitado do ADR-0038. Não se garante interpretar qualquer texto nem pedido comercial completo.

Mensagens de WhatsApp usam linguagem natural, números/comandos destacados e blocos espaçados.
Não expor backend, IA, backup ou revisão humana ao cliente; detalhes técnicos ficam no painel/log
sanitizado. No financeiro, manter data-limite da informação, sinal do saldo e gates existentes,
sem chamar saldo de dívida. Indisponibilidade pede conferência da equipe sem mostrar valores estimados.
Recebimento de pedido só significa encaminhamento: equipe confirma valor, produtos e preparo,
sem afirmar produção/entrega ou pagamento recebidos antes da conferência. Não alterar textos
personalizados já salvos pela loja. Pausa por resposta da equipe está no ADR-0028 e no dono de atendimento.

## Quentinha para entrega ou retirada

O [ADR-0033](../decisions/0033-quentinha-delivery-e-troco.md) define novos pedidos do restaurante:
só quentinha QT de tamanho único, quantidade explícita e entrega ou retirada na loja. A publicação
admite `somenteQuentinhas`, ligado por padrão e configurável no editor. O pedido captura a política
na criação; pedidos anteriores conservam seus formatos, modalidades e etapas. Hortifruti conserva
roteiro próprio. Reservas, EX/RF e consumo local seguem para pessoa; retirada no local é retirada.
Tamanhos futuros dependem de catálogo e decisão. Selecionar prato registra QT e pergunta quantas
quentinhas, sem pedir formato ou inventar quantidade.

Pagamento pergunta se será dinheiro; cartão/PIX usam a maquininha que acompanha entregas.
Preferência específica já informada não precisa ser repetida. Ausência continua pendência.
Na entrega, dinheiro pede SEM TROCO ou valor para o qual o cliente precisa de troco. Guardar declaração sem
calcular total, diferença ou recebimento. Troca de pagamento invalida troco anterior. Negação ou
incerteza não constitui escolha. Valores de troco ficam locais e fora da IA; apenas SEM TROCO
afirmativo sem números pode acompanhar o contexto mínimo do ADR-0038.

Resumo e comanda mostram informação de troco para conferência; ausência aparece como pendência.
Liberação manual do ADR-0032 continua disponível antes dessa resposta, sem impressão automática.
Não reescrever publicações nem pedidos reais: novo pedido captura o padrão vigente, e o editor
permite desativar esse perfil em lojas com outro roteiro.

## Limites de cozinha

Até 8 itens de refeição e 50 unidades por item. Formato solicitado depende da conferência humana;
opções de bebida/sabores em refeições entram como pedido adicional/observação, ainda sem preço.
Hortifruti registra texto original, inclusive unidades/kg quando informados, sem carrinho precificado
ou resolução comercial completa. A comanda ressalta a conferência humana de produtos/quantidades/unidades.
Não afirmar que todo o pedido comercial esteja estruturado. Ajuste depois da confirmação usa a
edição humana descrita acima e exige nova aprovação; extras seguem sem orçamento automático.

Resumo longo permanece completo no painel e exige atendente no WhatsApp. Imprimir só produz HTML
local, logo/contatos e papel configurado; a fila não comprova entrega física. Falha/cancelamento ou
90 segundos sem callback não repetem a saída. Conferir a fila antes de qualquer nova via.
O proprietário aprovou a impressão física anterior e forneceu foto para ajustar a organização.
O novo layout exige nova conferência no papel; prévia/E2E não comprovam corte, densidade ou driver.
O driver/Bematech e conversa no aparelho precisam de ensaio assistido. O teste real Gemini acima
não valida o ciclo completo de pedido nem os outros providers.

Retenção usa classificações existentes: rascunho/contexto 30 dias; pedidos revisados/aprovados/cancelados
seguem conteúdo de mensagem (180 dias configuráveis), incluindo histórico/motivo/endereço; exclusão
por retenção remove snapshots e metadado de conclusão em cascata. Associação mínima de telefone usa
o mesmo prazo de conteúdo. Contadores de IA usam 30 dias, sem prompts. Auditoria
de revisão registra loja/pedido/revisão/ação/instante, não valores ou texto das observações, e segue
o prazo configurável de auditoria de 12 meses.
