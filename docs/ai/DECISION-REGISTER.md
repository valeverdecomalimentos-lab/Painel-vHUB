# Registro de Decisões — Painel vHUB

Em 2026-10-22, o proprietário trouxe conversa de pedido interrompido e solicitou interpretação e
padronização com acumulação de campos, atendimento por etapas como alternativa e retirada sem
pergunta de pagamento. O [ADR-0039](../decisions/0039-pedido-natural-incremental-e-pagamento-na-retirada.md)
registra a política dos novos QT, quantidade antecipada, observações negativas e endereço/PIX
locais, preservando campos anteriores, identidade, pausas humanas e dados pessoais fora do provedor.

Em 2026-10-22, o proprietário reiterou interpretação de pedidos difíceis, dúvidas sobre dados
existentes e uma única versão do hortifruti, com original e atendimento local quando faltar IA.
O [ADR-0038](../decisions/0038-ia-em-duvidas-e-pedidos-sem-duplicacao.md) limita a IA a escolhas
validadas e seleção de fatos públicos, preservando vínculo/endereço fora do provedor e conferências
adicionais com atendente. Não inventar quantidade, estoque, preço ou recebimento.

Em 2026-10-20, o proprietário pediu cozinha somente após a montagem, menos ações visíveis, retirada
da linha do tempo e várias quentinhas distintas na mesma comanda. Decisão registrada no
[ADR-0037](../decisions/0037-cozinha-apos-montagem-e-varias-quentinhas.md). Rascunhos e histórico
permanecem preservados; impressão manual incompleta continua por escolha explícita.

Complemento de 2026-10-20: proprietário autorizou receber o pedido ao mostrar a prévia, anexar a
continuação diária e enviar aviso único de produção após a impressão manual da comanda, conforme
[ADR-0036](../decisions/0036-previa-recebida-producao-e-operacao-compacta.md). Correções e extras são
preservados antes/depois do corte; restrições exigem conferência humana. Alertas Windows e cartões
compactos para pratos/clientes foram solicitados na mesma decisão.

Complemento de 2026-10-16: proprietário autorizou saldo devedor e últimas dez compras vinculados
ao número atual verificado do WhatsApp. [ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md)
aceita origem nativa do backup manual, mantendo vínculo único, geração do canal e limite de 48 horas.
Não autoriza consulta de terceiros nem transforma monitor do Drive em escuta do Firebird vivo.

Complemento no mesmo ADR: proprietário especificou resumo numerado de 1 a 10, apenas ticket/data,
e abertura de itens/valores pela posição escolhida. Contexto durável e limitado à lista apresentada;
nova base/sessão exige nova consulta, sem ampliar acesso financeiro.

Complemento aceito em 2026-10-10: publicação diária editável, pedidos com finalização humana,
validade financeira de origem e acompanhamento diário de backup estão no
[ADR-0016](../decisions/0016-validade-consumer-e-pedidos-assistidos.md).

Complemento de 2026-10-11: o proprietário pediu seleção contextual de pratos, IA para escolhas e
observações preservadas até a cozinha. O [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md)
mantém finalização humana, resumo determinístico e impressão manual; não autoriza produção automática.

> Registro das decisões humanas que governam a arquitetura. D-01 a D-10 foram concluídas em
> 2026-09-28; mudanças materiais exigem reabertura do ADR correspondente.

## Como responder

Responda pelo identificador, por exemplo: `D-01: uma loja por instalação; D-02: manter o canal
atual no MVP, com adapter substituível`. Se uma opção não estiver adequada, descreva a regra
desejada. A resposta deve refletir a operação comercial real, não uma preferência técnica.

## Painel

| ID   | Decisão necessária                  | Estado                | Bloqueia                        |
| ---- | ----------------------------------- | --------------------- | ------------------------------- |
| D-01 | Lojas por instalação                | confirmado            | modelo de dados e licenciamento |
| D-02 | Canal WhatsApp                      | confirmado            | adapter web e contingência      |
| D-03 | Fonte Consumer/Firebird             | confirmado            | importação, sync e segurança    |
| D-04 | Consentimento e política de envio   | confirmado            | campanha e atendimento          |
| D-05 | IA, custos e fallback               | confirmado            | configuração e atendimento      |
| D-06 | Licença, ativação e offline         | confirmado            | update e suporte comercial      |
| D-07 | Governança, retenção e exclusão     | confirmado            | dados, backup e diagnóstico     |
| D-08 | Fronteira vHUB versus marca da loja | confirmado            | tema, installer e suporte       |
| D-09 | Regras financeiras não comprovadas  | confirmado para o MVP | cobrança e testes               |
| D-10 | Backup de segredos e sessão         | confirmado            | recuperação e suporte           |

## D-01 — Lojas por instalação

**Evidência:** o legado é uma instalação operacional de uma loja; o alvo será comercializado para
várias empresas. O modelo simultâneo ainda não foi escolhido.

**Opções:**

- uma loja ativa por instalação, com migração futura possível;
- várias lojas simultâneas, com isolamento de dados, credenciais, sessão e permissões;
- uma instalação com várias lojas configuradas, mas somente uma operação ativa por vez.

**Impacto:** altera chaves de dados, UX, sessão WhatsApp, branding, backup, licença e update.

**Resposta necessária:** escolher uma opção e informar se uma empresa pode trocar a loja ativa sem
reinstalar.

ADR preparado para revisão: `docs/decisions/0005-installation-scope.md`.

## D-02 — Canal WhatsApp

**Evidência:** o legado usa automação web funcional; o risco comercial e operacional está registrado
no Discovery. O domínio precisa ser independente do canal.

**Opções:**

- continuar com automação web no primeiro produto comercial;
- exigir API oficial desde o início;
- manter um adapter compatível com ambos e liberar somente o canal aprovado por instalação.

**Decisão aceita:** adapter substituível com automação web ativa no MVP. Perda de sessão pausa a
fila, exige reconexão manual e reconciliação e nunca provoca reenvio automático. O proprietário
assume as decisões legais e comerciais do canal; a engenharia assume estabilidade, desempenho,
observabilidade e prevenção de duplicidade.

ADR aceito: `docs/decisions/0006-whatsapp-channel.md`.

## D-03 — Fonte Consumer/Firebird

**Evidência:** o legado restaura backup ou consulta cópia isolada; não existe integração viva segura.

**Opções:**

- somente snapshots importados;
- snapshot agendado a partir de uma cópia operacional autorizada;
- leitura ao vivo, com janela, credencial, driver, concorrência e rollback definidos.

**Impacto:** risco ao PDV, frescor do saldo, performance, credenciais e responsabilidade por dados.

**Decisão confirmada:** no MVP, cada loja configura uma pasta pública do Google Drive e o sistema
consulta o backup válido mais recente a cada 30 minutos por padrão. Uma futura leitura Firebird
autorizada poderá assumir a fonte principal, mantendo o Drive como fallback.

ADR aceito para o MVP: `docs/decisions/0007-consumer-source.md`.

## D-04 — Consentimento e política de envio

**Evidência:** o legado não registra finalidade, opt-in, opt-out ou supressão persistente; campanhas
consideram clientes elegíveis pelo telefone.

**Decisão aceita:** política separada por finalidade, opt-out imediato, reentrada explícita, janela
09:00–18:00, retenção proativa no máximo a cada 14 dias e aprovação humana. Atendimento iniciado
pelo cliente não concede autorização para campanha. O cliente escolhe bloquear divulgação,
lembretes, cobrança cordial ou todas as mensagens proativas; o atendimento solicitado continua
disponível. Cobrança nunca é automática.

ADR aceito: `docs/decisions/0008-consent-and-suppression.md`.

## D-05 — IA, custos e fallback

**Evidência:** o legado usa provedores externos para copilot; o alvo quer atendimento ao cliente e
configuração pelo front.

**Opções:**

- chave do cliente armazenada localmente;
- serviço vHUB com cobrança/limite por instalação;
- modelo local ou híbrido para intenções de baixo risco.

**Resposta necessária:** quem fornece a chave, quem paga, limite mensal, modelos permitidos, dados
que podem sair da máquina, fallback sem IA e quando escalar para pessoa.

ADR preparado para revisão: `docs/decisions/0009-ai-provider-governance.md`.

## D-06 — Licença, ativação e offline

**Evidência:** o produto será comercializado e precisa de update/supporte; não há licença no legado.

**Resposta necessária:** plano, ativação, renovação, grace period, limite de dispositivos/lojas,
funcionamento offline, revogação, transferência e modo de emergência.

ADR preparado para revisão: `docs/decisions/0010-licensing-and-activation.md`.

## D-07 — Governança, retenção e exclusão

**Evidência:** o sistema tratará PII, histórico de compras, cobrança, mensagens e credenciais.

**Decisão aceita:** política local por categoria, prazos configuráveis, exclusão e exportação
auditadas e restauração validada sem reativar filas ou autorizações.

ADR aceito: `docs/decisions/0011-data-governance-retention.md`.

## D-08 — vHUB versus marca da loja

**Evidência:** Vale Verde é apenas o legado; vHUB é o produto comercial; identidade visual da loja
precisa ser configurável sem fork.

**Proposta não aprovada:** vHUB permanece publisher, assinatura, update e identidade de suporte;
loja controla nome operacional, logo, cores, textos e cardápio.

**Resposta necessária:** onde a marca vHUB deve aparecer obrigatoriamente e quais ativos podem ser
substituídos. O ícone oficial `Void-Cla` ainda será fornecido.

ADR preparado para revisão: `docs/decisions/0012-branding-and-white-label.md`.

## D-09 — Regras financeiras não comprovadas

**Evidência:** o legado tem cobrança real, mas qualquer diferença de cálculo, vencimento, juros,
PIX, desconto ou comunicação pode gerar dano financeiro.

**Decisão aceita para o MVP:** todo saldo positivo válido pode aparecer como informação ao
administrador, sem limiar obrigatório. O produto preserva origem e data, não infere vencimento,
juros, desconto ou acordo e nunca envia cobrança automaticamente. Cliente consulta apenas o próprio
saldo após vínculo único do telefone e opção da loja habilitada.

ADR aceito: `docs/decisions/0014-assisted-collections.md`.

## D-10 — Backup de segredos e sessão

**Evidência:** caminhos, chaves, sessão WhatsApp e configuração precisam ser operáveis pelo cliente,
mas não podem vazar em Git, diagnóstico ou backup comum.

**Decisão aceita:** recuperação local protegida, exportação portátil somente de configuração não
sensível e reconexão por QR. Credenciais e sessão não são portáteis e não entram em diagnóstico,
Git, backup comum ou pasta Consumer.

ADR aceito: `docs/decisions/0013-secrets-and-session-backup.md`.

## Critério de encerramento

Uma decisão sai deste registro somente quando: a resposta do proprietário está registrada, as
consequências foram aceitas, o ADR correspondente foi criado ou atualizado, o grafo foi ligado e
os documentos dependentes deixaram de conter a pendência.

## Respostas do proprietário — 2026-09-27

As respostas abaixo registram a direção de produto recebida e os parâmetros técnicos aceitos.

### D-01 — Lojas por instalação

Aceita a opção **C**: uma instalação pode manter várias lojas configuradas, mas somente uma loja
opera por vez. A troca de loja é uma troca de contexto operacional, não operação simultânea.

### D-02 — Canal WhatsApp

Confirmação de 2026-09-28: o produto mantém porta substituível e usa automação web compatível com o
legado como adapter ativo do MVP. O proprietário assume as decisões legais e comerciais do canal.
Em perda de sessão ou estado inconsistente, a engenharia pausa a fila, exige reconexão manual e
reconciliação e não executa failover ou reenvio silencioso.

### D-03 — Fonte Consumer/Firebird

O MVP usa snapshot agendado de cópia operacional autorizada. Leitura ao vivo é uma expansão futura,
somente após janela, credencial, driver, concorrência e rollback estarem definidos. Google Drive deve
ser suportado para automação de backup; a arquitetura deve permitir fontes de banco além do Consumer,
sem implementar adaptadores não priorizados. Falta definir frequência máxima do snapshot.

Complemento de 2026-09-28: cada cliente informa a própria pasta do Google Drive; nenhum link é
embutido como padrão. O sistema deve selecionar o backup válido mais recente e usar essa fonte como
fallback quando uma futura leitura Firebird autorizada falhar ou estiver desligada. O fluxo real do
legado confirma intervalo padrão de 30 minutos, deduplicação e preservação do último snapshot válido.

Confirmação de 2026-09-28: o MVP mantém o comportamento do legado com pasta pública configurável e
intervalo padrão de 30 minutos. Leitura Firebird permanece evolução futura; quando existir, o Drive
continua disponível como fallback. Com isso, D-03 está confirmada para o escopo do MVP.

### D-04 — Consentimento e política de envio

O produto preserva campanhas separadas por objetivo, incluindo cobrança e divulgação, e amplia o
atendimento personalizado: respostas rápidas pré-definidas, IA contextualizada pela loja, consulta de
produtos e recomendações baseadas em histórico. A meta é reduzir envios em massa, evitar bloqueios e
melhorar retenção com atendimento de qualidade. Finalidades, opt-out, reentrada, frequência,
silêncio e cobrança assistida seguem o ADR-0008 aceito.

Complemento de 2026-09-28: retenção deve combinar sinais do histórico Consumer, como dias sem
comprar, ritmo individual, produtos recorrentes e preferência por dia da semana. O exemplo de três
dias sem compra é configurável e só tem valor quando comparado ao comportamento daquele cliente. A
IA pode explicar a oportunidade e redigir uma mensagem, mas a elegibilidade permanece determinística
e subordinada a consentimento, supressão, frequência, disponibilidade do produto e frescor do dado.
Essas regras autorizam somente os fluxos limitados e auditáveis definidos no ADR-0008.

Complemento de 2026-09-29: `PARAR` bloqueia todas as finalidades proativas imediatamente, enquanto
comandos e menu de preferências permitem recusa granular de divulgação, retenção e cobrança cordial.
Cada alteração recebe confirmação determinística e só pode ser revertida por manifestação explícita.

### D-05 — IA, custos e fallback

A chave do provedor é do cliente e fica armazenada localmente. Intenções de baixo risco podem usar
modelo local ou híbrido. A indisponibilidade de IA não pode interromper as demais automações.

Complemento de 2026-10-11: Gemini atual e IA local futura usam a porta limitada de pedidos do
ADR-0019. Após falha reportada, o proprietário pediu opções de modelos válidos. A consulta do
catálogo é explícita, com escolha/salvamento/teste separados e diagnóstico sanitizado; não escolhe
ou habilita modelo automaticamente nem muda a política de credenciais. Ver complemento no
[ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md).

### D-06 — Licença, ativação e offline

O produto será vendido como licença vitalícia distribuída a clientes pagantes, sem ativação em runtime.
Não haverá entitlement, assinatura recorrente, grace period ou bloqueio online.

### D-07 — Governança, retenção e exclusão

O produto tratará PII, histórico de compras, cobrança, mensagens e credenciais para melhorar retenção,
sem comportamento abusivo ou disparos em massa.

Pacote técnico aceito no ADR-0011: histórico de compras por 13 meses, mensagens por 180 dias,
auditoria por 12 meses, snapshot bruto por até 7 dias e 14 backups diários, todos configuráveis e
com restauração em área temporária.

### D-08 — vHUB versus marca da loja

vHUB permanece no ícone do programa e nos créditos de rodapé. A identidade visual operacional deve
ser configurável pela loja. Vale Verde pode ser usada somente como exemplo de configuração, jamais
como identidade fixa. O ícone oficial `Void-Cla` foi recebido e preservado; sua fonte usada no empacotamento está registrada na matriz
de prontidão. Complemento de 2026-10-11: o proprietário pediu perfil com logo/contatos reutilizados
na impressão, organização por abas e catálogo diário por slots. Ver ADR-0018; impressão manual de
cardápio não confirma pedidos nem constitui comanda de produção.

### D-09 — Regras financeiras não comprovadas

Confirmação de 2026-09-28: informações financeiras são prioritariamente informativas para
administradores. O produto cria lembrete para revisão individual e nunca envia, agenda, reenvia ou
aprova cobrança automaticamente ou em lote.

O operador pode adiar, descartar, tratar presencialmente ou solicitar uma prévia cordial. O envio
pelo adapter ativo exige revalidação de D-04 e confirmação individual do cliente, valor, texto e
momento. Falha ou resultado indeterminado volta para revisão humana, sem retry automático. O limite
aceito está no ADR-0014.

Complemento de 2026-09-28: todo saldo positivo válido pode gerar lembrete informativo, sem limiar
obrigatório. A tela preserva origem e data; não calcula vencimento, juros, desconto ou acordo. O
cliente só consulta o próprio saldo após vínculo único do telefone e configuração da loja.

Complemento de 2026-10-10: telefones Consumer aparecem separados no perfil; celular e principal
podem identificar o próprio cliente somente por vínculo único. Recados não autoriza financeiro.
Completar campos omitidos do mesmo backup preserva origem e registros fechados. O proprietário
autorizou retomar somente a conversa de teste, preservando histórico e preferências. Retomadas
futuras exigem confirmação individual na interface. Ver ADR-0017.

### D-10 — Backup de segredos e sessão

O produto precisa de backup recuperável e de segurança proporcional à operação interna, sem criar
fricção desnecessária no uso cotidiano. A proteção mínima continua obrigatória: segredo não entra em
Git, logs ou diagnóstico; restauração informa o conteúdo.

Pacote técnico aceito no ADR-0013: recuperação local protegida, exportação portátil apenas de
configuração não sensível e reconexão por QR. Credenciais e sessão não são portáteis e nunca entram
na pasta pública do Consumer.

### Complemento — gestão humana de pedidos

Em 2026-10-11, o proprietário pediu identificação legível, concluídos, histórico e edição humana
de pedidos. Gestão local aceita no [ADR-0020](../decisions/0020-identificacao-e-gestao-humana-pedidos.md),
sem nova autoridade financeira, envio automático, exclusão ou integração Firebase implícita.

### Complemento — comanda e dados do pedido

Em 2026-10-12, após aprovar impressão física anterior, o proprietário pediu comanda compacta,
campos destacados, endereço cadastrado quando disponível e escolha PIX/débito/crédito/dinheiro.
Aceito no [ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md): endereço por
telefone atual único e backup vigente; pagamento é só preferência, nunca prova de recebimento.
Comanda/prévia continuam separadas do cardápio e dependem de aprovação humana.

### Complemento — pedidos dinâmicos e hortifruti

Em 2026-10-12, proprietário pediu menos perguntas, alternativas independentes e distinção de
restaurante/hortifruti no delivery, mantendo confirmação humana. Aceito no
[ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md). Consulta própria diária
mantém verificação do telefone/sessão e origem até 48h; não autoriza financeiro por nome nem acesso
vivo implícito ao Firebird. Loja ativa já estava habilitada, mas a projeção local não tinha origem
vigente comprovada; leitura diagnóstica não mudou configuração/dados nem dispensou o bloqueio.

Ainda em 2026-10-12, proprietário reproduziu falha ao responder batata, pediu comandos destacados,
guarnição/salada por etapa e navegação por números ou solicitações escritas. Complemento aceito no
ADR-0022: resolvedor/evidência comuns, sem mudar snapshot, confirmação humana ou retomar handoff
implicitamente. Mensagens e limites pertencem a Pedidos assistidos.

### Complemento — encerrar atendimento e retomar bot

Em 2026-10-12, o proprietário autorizou a opção conjunta confirmada ao concluir/cancelar um pedido.
Complemento no ADR-0020: comando opcional, inicialmente desmarcado, com gravação atômica do pedido
e retomada individual. Não libera outros contatos, remove supressão/preferências nem envia agora.
Pedidos já encerrados não são retomados retroativamente; sua pausa exige a ação individual existente.

### Complemento — MENU e continuidade da espera

Em 2026-10-12, proprietário autorizou MENU em todos os estados de atendimento próprio e escolheu
**uma mensagem após cinco minutos e respostas ao cliente**, sem lembretes periódicos. Aceito no
[ADR-0023](../decisions/0023-reinicio-menu-e-continuidade-ia.md), validado em 2026-10-13. Assumir
pausa a ajuda; MENU não apaga histórico/pedidos confirmados, cotas ou preferências. IA continua
estruturada e não recebe financeiro/PII; telefone/snapshot financeiro mantêm seus gates.

### Complemento — rascunho abandonado

Em 2026-10-13, proprietário confirmou proposta de preservar rascunho ao voltar com oi/olá,
oferecer Continuar/Recomeçar/Atendente e testar abandono em cada etapa. Aceito no
[ADR-0024](../decisions/0024-retomada-segura-rascunho-abandonado.md), sem novos disparos automáticos.
Não confundir decisão de continuar com confirmação final; reconferir publicação e preservar notas,
histórico, preferência e revisão humana. Retenção permanece a existente.

### Complemento — hortifruti simplificado sem IA

Em 2026-10-13, proprietário pediu lista → entrega/retirada → endereço necessário → pagamento,
sem IA nesse setor. Aceito no [ADR-0025](../decisions/0025-hortifruti-simplificado-sem-ia.md):
forma válida com campos completos encaminha o resumo, sem observação/CONFIRMAR extras do cliente.
Não é aprovação comercial nem pagamento recebido; revisão da loja e impressão manual permanecem.
Restaurante conserva o roteiro. Regras e exceções pertencem ao dono de Pedidos assistidos.

### Complemento — pedido livre e menos perguntas

Em 2026-10-13, o proprietário pediu aceitar texto livre do hortifruti sem obrigar formato, ou
interpretar por IA, e reduzir perguntas opcionais do restaurante. O `asa.txt` preenchido foi
relido como evidência local; não copiar conversas/PII reais para testes, documentos ou grafo.
Aceito no [ADR-0026](../decisions/0026-pedido-livre-hortifruti-e-menos-perguntas.md): guardar texto
literal, aproveitar solicitação anterior ao setor e continuar modalidade/endereço/pagamento.
Não inferir produto/quantidade/unidade; IA permanece fora do hortifruti. Restaurante aceita 1qt,
não repete formato já informado e vai da salada à modalidade, permitindo observação sem pergunta
obrigatória. Preservar notas e rascunhos antigos; silêncio/mídia não confirmam. Aprovação comercial
e impressão manual permanecem humanas. Regras e exceções pertencem a Pedidos assistidos.

### Complemento — tradução limitada, pausa da equipe e linguagem

Proprietário autorizou manter o roteiro automático e usar IA como tradutora de mensagens difíceis,
restrita ao publicado, e pausar a conversa por dez minutos renováveis ao responder diretamente no
WhatsApp. Aceito nos ADRs [0027](../decisions/0027-ia-tradutora-de-pedidos.md) e
[0028](../decisions/0028-pausa-por-mensagem-do-atendente.md), complementando somente as restrições
indicadas dos ADRs anteriores. Lista literal continua funcionando sem IA. Publicações e efeitos
precisam reconferir intervenção; pedidos, preferências e pausas permanentes são preservados.
Em 2026-10-15, autorizou naturalizar mensagens sem detalhes internos, sem antecipar confirmação
comercial, pagamento recebido, início do preparo ou entrega. Textos personalizados salvos são mantidos.

### Complemento — impressora salva por loja

Em 2026-10-15, proprietário pediu salvar e poder trocar impressora para eliminar seleção a cada
impressão. Aceito no [ADR-0029](../decisions/0029-impressora-salva-por-loja.md): fila explícita por
loja, impressão ainda manual, sem mudar padrão do Windows ou imprimir pedido na chegada.
Modo diálogo continua removendo seleção; nome ausente/falha não troca nem repete automaticamente.

### Complemento — seleção financeira por criação

Decisão financeira de 2026-10-16: o proprietário determinou ignorar excluídos e escolher, em
duplicados ativos do mesmo telefone, o cadastro mais recente. Aceita no
[ADR-0031](../decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md), somente por DATAINSERT
comprovado e único. Ausência, invalidade ou empate mantém bloqueio. Não mesclar contas; origem,
sessão, geração e demais gates continuam obrigatórios. Donos: Atendimento e Fonte Consumer.

### Complemento — pedido incompleto e escolhas agrupadas

Em 2026-10-17, proprietário autorizou impressão manual sem modalidade, pagamento ou confirmação
final do cliente e pediu mais interpretação, com atendimento independente de IA disponível.
Aceito no [ADR-0032](../decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md): equipe
libera rascunho com conteúdo, com pendências visíveis e origem humana, pausa e auditoria atômicas.
IA/local aproveitam escolhas explícitas agrupadas, recusando negação/incerteza/conflitos sem
inventar dados ou recebimento. Não habilitar IA nem efeitos externos automaticamente.

### Complemento — quentinha, entrega/retirada e troco

Em 2026-10-17, proprietário esclareceu que o restaurante atende delivery/retirada de quentinhas
de tamanho único. Aceito no [ADR-0033](../decisions/0033-quentinha-delivery-e-troco.md): pular formato,
pedir quantidade, encaminhar reservas a pessoa e distinguir dinheiro para informação de troco.
Demais pagamentos usam maquininha que acompanha entregas. Política configurável por publicação,
sem converter pedidos antigos ou inferir pagamento/troco ausentes. Tamanhos futuros ficam pendentes.

### Complemento — distinção visual de clientes e pedidos

Em 2026-10-15, proprietário pediu separar nomes, perfis e comandas por destaque e cores porque
o painel estava excessivamente branco. Ajuste de apresentação dentro dos ADRs 0003/0018, sem
nova decisão arquitetural: estados também escritos, temas claro/escuro, saldos sem interpretação
por cor e impressão térmica preservada. Regras pertencem a Identidade da loja.

### Complemento — atualização Consumer e rascunho impresso

Em 2026-10-19, o proprietário autorizou reutilizar a pasta Drive e a credencial Firebird protegida
já informadas, para tentar atualizar a projeção Consumer toda vez que o vHUB abrir. Aceito no
[ADR-0034](../decisions/0034-atualizacao-automatica-consumer-e-rascunho.md): falha conserva o último
snapshot fechado, sem Firebird de produção ou segredo em log. Endereço segue telefone verificado e
o cadastro ativo mais recente único. Rascunho com conteúdo pode ser impresso manualmente identificado,
e cancelamento/conclusão usam confirmação por botão sem checkbox ou retomada automática do bot.

### Complemento — perfis comportamentais e campanhas manuais

Em 2026-10-23, o proprietário pediu análise do perfil de consumo e campanhas para o fim de semana.
Aceito no [ADR-0040](../decisions/0040-perfis-comportamentais-e-campanhas-manuais.md): histórico local
completo do snapshot para comportamento, caderno para revisão e divulgação manual com seleção,
teste, confirmação, fila separada, recuperação e relatório. Implementa a preferência inicial
revisada em 05/10 do ADR-0008 sem apagar recusas. Retenção autônoma não é conectada por esta tarefa;
nenhum envio comercial foi feito durante implementação/testes.

### Complemento — quentinhas individuais e automação condicionada

Em 2026-12-05, o proprietário pediu escolhas individuais por quentinha, dúvidas naturais sem
repetição infinita, novos pedidos independentes e impressão automática para pedidos completos
inequívocos. Confirmou as abas Cozinha, Conferência, Rascunhos e Histórico. O
[ADR-0042](../decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md) registra
a autorização, os gates, a compatibilidade e as alternativas rejeitadas. Em 2026-12-06 reiterou
a manutenção do produto atual com motor e adapters separados. A decisão não ativa um canal
WhatsApp alternativo, acesso ao PDV ou nova política financeira.

### Complemento — continuidade autônoma e proteção sob carga

Em 2026-12-07, o proprietário autorizou continuar até atender `apiconsumer.md` e incorporar
melhorias necessárias, mantendo segurança e qualidade. A revisão reproduziu perda da proteção
de opt-out ao saturar o limite do novo gravador. O [ADR-0044](../decisions/0044-admissao-limitada-e-protecao-proatividade.md)
registra reserva finita para proteção e bloqueio conservador durável de campanhas em falha extrema.
Não há consentimento presumido, liberação automática após reinício ou autorização adicional de envio.
Fatos de versão/licença e homologação real continuam exigindo evidência; implementação local não
equivale ao aceite integral das integrações.
