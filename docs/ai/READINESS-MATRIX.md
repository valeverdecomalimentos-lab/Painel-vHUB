# Matriz de Prontidão — Painel vHUB

- **Data:** 2026-12-11
- **Dono:** `docs/ai/EXECUTION-PLAN.md`
- **Uso:** orientar retomada e impedir que um rascunho seja confundido com autorização de implementação

## Fundação V2

| Capacidade               | Evidência local                                                                             | Aceite ainda necessário                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| F2 — conexão operacional | reversão compartilhada, drenagem e proteção de contexto; revisão de prioridade em andamento | concluir testes de saturação preservando recusas e intervenção                      |
| F3 — carga               | 1.536 transações sintéticas WAL, gravador único e reabertura íntegra                        | medição ponta a ponta e limites das demais capacidades                              |
| F4 — seleção de fonte    | contratos e fakes para endereço/catálogo; contingência somente por indisponibilidade        | composição com leitores reais e homologação separada do Firebird vivo               |
| F5 — protocolo parceiro  | quatro contratos, SQLite, HTTP, composição local e token por loja no painel                 | publicação do pedido assistido, serviço ativo e homologação no PDV real             |
| F6 — liberação           | critérios descritos em `apiconsumer.md`                                                     | versão/licença/rede, segurança, responsável por efeito, migração e duas instalações |

## Estado por objetivo

| Objetivo        | Artefato                          | Evidência atual                                                             | Bloqueio para aceitar                                              |
| --------------- | --------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| O-00/O-01/O-01A | contexto, Discovery e tecnologia  | documentos revisados e ferramentas verificadas                              | nenhum conhecido                                                   |
| O-02            | arquitetura alvo                  | D-01 a D-10 aceitas e ADR-0015 registrado                                   | nenhum                                                             |
| O-02A           | registro e ADRs                   | respostas do proprietário registradas em 2026-09-27                         | nenhum                                                             |
| O-03            | modelo de domínio                 | regras de instalação, Consumer, retenção, cobrança e atendimento            | nenhum para implementação incremental                              |
| O-04            | fronteiras de módulos             | donos, ports e direção de dependências                                      | detalhar contrato por incremento                                   |
| O-05            | dados e migrations                | snapshots, retenção e backup possuem decisões aceitas                       | schema e restauração por incremento                                |
| O-06            | integrações                       | baseline aceita; validação real assistida em implementação                  | testes do adapter e recuperação                                    |
| O-07            | IA e atendimento                  | menu, ferramentas, Gemini/OpenAI, fallback e handoff aceitos                | nenhum decisório                                                   |
| O-08            | MCP                               | configuração e health checks registrados                                    | nenhum conhecido                                                   |
| O-09            | segurança                         | threat model, retenção e cofre possuem decisões aceitas                     | runbooks antes de produção                                         |
| O-10            | update                            | manifesto HTTPS, assinatura, compatibilidade e rollback                     | certificado e endpoint antes de publicar                           |
| O-11            | migração                          | ondas, staging, cutover e rollback                                          | ensaio antes de corte real                                         |
| O-12            | ADRs faltantes                    | D-01 a D-10 e ADR-0015 aceitos                                              | nenhum conhecido                                                   |
| O-13            | fundação de código                | kernel, IPC, shell, domínio, recepção e SQLite transacional                 | IA, Consumer e adapters por fatia                                  |
| O-13J           | persistência e outbox             | schema v2, reserva, comprovante, retenção e recuperação                     | piloto e observação operacional                                    |
| O-13K0          | validação operacional real        | QR e envio manual aprovados pelo operador em duas contas próprias           | entrada automática, reset e restauração                            |
| O-13N           | credenciais Gemini/OpenAI         | cofre do Windows e interface sem retorno da chave em claro                  | teste dos providers e adapters reais                               |
| O-13O           | sessão QR operacional             | QR sem identificador do renderer e contexto local por loja ativa            | pareamento e restauração observados                                |
| O-13P           | campanhas                         | seleção, teste, confirmação, fila SQLite e relatório implementados          | ensaio comercial real com teste e confirmação                      |
| O-13L           | snapshot Consumer                 | 12 grupos, projeção local, origem e monitor diário persistidos              | reconciliação real                                                 |
| O-13V           | comanda e dados de entrega        | prévia do documento salvo, endereço verificado e pagamento escolhido        | reimportação autorizada e conferência do novo layout no papel      |
| O-13W           | pedidos dinâmicos e hortifruti    | campos individuais, escolhas combinadas e lista durável revisada            | republicar agrupamentos antigos e piloto com origem válida         |
| O-13X           | navegação por número/texto        | batata/verde sem handoff falso, etapas separadas e comandos destacados      | piloto após reabrir e retomar conversa anteriormente suspensa      |
| O-13Y           | encerramento e retomada conjunta  | conclusão/cancelamento e pausa confirmados atomicamente, sem envio imediato | piloto individual após reabrir compilação atual                    |
| O-13Z           | MENU e continuidade após espera   | reinício próprio, ajuda única em 5min e Assumir duráveis                    | piloto real; IA habilitada com chave/modelo válido e cota          |
| O-13AA          | retomada de rascunho interrompido | escolha durável, publicação/CAS e abandono nas 14 etapas testados           | piloto de interrupção/retorno e confirmação no WhatsApp            |
| O-13AB          | hortifruti simplificado sem IA    | lista/modalidade/pagamento e resumo direto; comanda após aprovação humana   | piloto do roteiro curto no WhatsApp e impressão manual             |
| O-13AC          | pedido livre e menos perguntas    | texto literal durável, solicitação inicial e etapas opcionais reduzidas     | piloto com lista livre, retorno de rascunho e impressão manual     |
| O-13AD          | IA tradutora limitada             | organização conservadora, original preservado e alternativa literal local   | piloto Gemini/local; lista ambígua não é normalizada por suposição |
| O-13AE          | pausa por resposta da equipe      | janela renovável de dez minutos, PN/LID, geração e barreira antes do SDK    | ensaio no celular, reconexão e pausa durante envio real            |
| O-13AF          | linguagem natural ao cliente      | financeiro e pedido sem jargão interno ou promessa de produção/recebimento  | conferir textos personalizados antigos e piloto conversacional     |
| O-13AG          | impressora salva por loja         | seleção/troca/remoção persistidas; destino exato, gate final e sem fallback | ensaio no driver/fila/papel real; offline pode ficar na fila       |
| O-13AH          | hierarquia visual operacional     | clientes/perfis separados, pedidos por situação e observações destacadas    | conferir visual com dados da loja; impressão térmica preservada    |
| O-13AO          | atualização e rascunho Consumer   | atualização ao abrir, endereço por telefone e rascunho manual               | ensaio com backup, credencial e papel autorizados                  |

## Paridade operacional com o legado

O [ADR-0042](../decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md) adiciona
combinações individuais, dúvidas locais, recuperação de roteiro e novo pedido independente,
além de abas por estágio e impressão automática opcional com reserva durável. Testes sintéticos
e revisão de regressões estão no checkpoint atual. Precisam de piloto: conversa com pratos e
acompanhamentos distintos, referência ambígua, segundo pedido, ativação explícita da política,
fila/driver/papel e confirmação de uma única via. Nenhum teste simulado comprova saída física.

O-13AT, [ADR-0040](../decisions/0040-perfis-comportamentais-e-campanhas-manuais.md): perfil usa
histórico completo do snapshot e caderno local para revisão. Divulgação manual tem seleção,
texto/imagem, teste e confirmação, fila separada, pausa/cancelamento e resultados por cliente.
Gates cobrem preferências, PN/LID, chegada pendente, saturação, fonte, revisão, sessão e prazo.
Retenção autônoma não é habilitada; falta piloto comercial concreto. Testes usam transporte simulado.

O-13AS, [ADR-0039](../decisions/0039-pedido-natural-incremental-e-pagamento-na-retirada.md): pedidos
inteiros/fragmentados preservam quantidade, observações negativas, endereço e pagamento fora da ordem.
Novos QT concluem retirada sem pergunta de pagamento; entrega e histórico preservam exigências.
Cardápio natural não altera pedido recebido. Campos pessoais ficam locais. Regressões simuladas e
SQLite não comprovam precisão do provedor real; faltam reabrir, testar no celular e conferir papel.

O-13AQ/AR, ADRs [0037](../decisions/0037-cozinha-apos-montagem-e-varias-quentinhas.md) e
[0038](../decisions/0038-ia-em-duvidas-e-pedidos-sem-duplicacao.md): cozinha separada de rascunhos,
várias combinações preservadas, menos ações e histórico mantido. Dúvidas explícitas conservam
montagem e usam fatos públicos; interpretação validada aproveita campos presentes e pergunta
ausentes. Hortifruti usa uma versão ou original em falha. Falta piloto do provedor real, WhatsApp
e papel; testes simulados e contadores de reserva não comprovam consumo/precisão da conta externa.

O-13AP, [ADR-0036](../decisions/0036-previa-recebida-producao-e-operacao-compacta.md): restaurante
recebe na prévia, inclui continuação e registra solicitações literais antes/depois do corte de
impressão. Aviso de produção é único, condicionado à aceitação pelo Windows e sessão conectada.
Cartões e modais compactam pratos/clientes; pedido e acréscimos geram alerta local genérico.
Suíte local, fronteiras simuladas e E2E isolado não comprovam mensagem/papel/notificação no perfil
real. `verify` continua com os achados Knip preexistentes; piloto operacional permanece pendente.

O-13AN, [ADR-0033](../decisions/0033-quentinha-delivery-e-troco.md): novos pedidos QT pulam formato,
mantêm quantidade explícita, entrega/retirada e dinheiro/troco ou maquininha. Histórico/hortifruti
preservados; troco local e impressão manual com pendências. Falta conferir roteiro no celular,
retomada e comanda no papel após reabrir e iniciar novo pedido.

O-13AM, [ADR-0032](../decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md): rascunho
com conteúdo pode ser liberado manualmente com pendências explícitas; pausa/auditoria/revisão e
impressão separada mantidas. Escolhas agrupadas de modalidade/pagamento têm fluxo local e IA
opcional validada. Falta ensaio no WhatsApp, prévia e papel real após reabrir.

O-13AL: cardápio preserva nomes/números dos slots ativos quando descrição e orientação excedem
legenda. Compactação e resposta única em texto cobrem o caso extremo; ensaio no WhatsApp pendente.

O-13AK, [ADR-0031](../decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md): proprietário
definiu ignorar excluídos e escolher duplicado ativo por criação DATAINSERT comprovada e única.
Complemento idempotente preservou snapshot/origem/importação; consultas internas liberaram saldo
e histórico. Faltam reabrir a compilação e conferir cadastro, tickets e valores no aparelho.

O-13AJ, complemento do ADR-0030: resumo só ticket/data, posições 1 a 10 e detalhe da compra escolhida.
Correspondência persiste por conversa; cliente/snapshot/ordem/validade/sessão/geração reconferidos.
MENU, expiração e intervenção retiram contexto. Faltam conferir o roteiro no aparelho e os valores.

O-13AI, [ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md): consulta própria
autorizada, até dez compras e saldo importado pelo telefone verificado e único. Backup manual novo
foi preparado/importado com origem nativa vigente; faltam consulta no aparelho e reconciliação de
valores. Acompanhamento do Drive não equivale a leitura do Firebird vivo.

O-13AH: separação visual de clientes, perfis, produtos e pedidos, com situação escrita além da cor.
Regras em [Identidade da loja](../domains/identidade-loja.md#hierarquia-visual-operacional).
Não altera impressão térmica, política financeira ou fluxo de atendimento.

O-13AG, [ADR-0029](../decisions/0029-impressora-salva-por-loja.md): preferir fila explicitamente salva
após clique manual, com modo diálogo removendo seleção. Perfil antigo continua legível; lista atual
e gates reconferidos antes do SDK. Testes/UI não comprovam equipamento, corte ou saída física.

O-13AD/AE, ADRs [0027](../decisions/0027-ia-tradutora-de-pedidos.md) e
[0028](../decisions/0028-pausa-por-mensagem-do-atendente.md): tradução opcional conserva texto e
fatos; falha continua no roteiro local. Mensagem própria externa ao SDK pausa aquele contato,
sem mensagens de expiração ou replay. Ferramentas externas à aplicação também causam pausa.
Assumir permanente continua separado. O-13AF naturaliza mensagens sem mudar autorização financeira,
validade de 48 horas, aprovação comercial ou confirmação de recebimento. Não substitui piloto real.

O-13AC, [ADR-0026](../decisions/0026-pedido-livre-hortifruti-e-menos-perguntas.md): hortifruti aceita
texto descritivo sem formato rígido e não inventa unidades. Restaurante deixa observação opcional
fora do caminho obrigatório, conserva notas e CONFIRMAR. Piloto no aparelho permanece necessário.

O-13AB, [ADR-0025](../decisions/0025-hortifruti-simplificado-sem-ia.md): hortifruti encaminha o
resumo após pagamento válido, sem observação geral/CONFIRMAR extras e sem IA no setor/espera.
Não aprova estoque/preço nem pagamento; loja mantém revisão e impressão manual.

O-13AA, [ADR-0024](../decisions/0024-retomada-segura-rascunho-abandonado.md): retomada durável de
rascunho após saudação/expiração, três escolhas explícitas e testes nas 14 etapas. Não há lembrete
novo nem confirmação implícita. Piloto de interrupção/retorno no aparelho permanece necessário.

O-13Z, [ADR-0023](../decisions/0023-reinicio-menu-e-continuidade-ia.md): MENU funciona em pausas
próprias sem apagar confirmado/histórico; ajuda única não é campanha nem chat generativo livre.
Assumir e aprovação/edição pausam continuidade. Mensagens antigas não são drenadas após troca
de sessão/reinício. Não resolve as pendências de reconciliação Consumer/campanhas.

| Área             | Situação no vHUB                                                                   | Falta para substituir o legado                                               |
| ---------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| WhatsApp Web     | QR, sessão, entrada, outbox unitária e cardápio com texto/imagem                   | piloto do menu com mídia, reset e restauração                                |
| Consumer         | projeção local, origem persistida, acompanhamento diário e atualização na abertura | reconciliação real                                                           |
| Campanhas        | divulgação manual e recuperação durável implementadas                              | piloto comercial com teste e confirmação concretos                           |
| Cobrança         | regra assistida definida                                                           | alertas financeiros reais e envio cordial somente por confirmação individual |
| Atendimento e IA | refeições e lista de hortifruti persistidas, IA BYOK limitada e comanda revisada   | piloto dos providers/WhatsApp/impressora e catálogo/carrinho precificados    |
| Dashboard        | shell organizado, perfil/contatos/logo persistidos e impressão manual do cardápio  | indicadores reais e piloto do driver/impressora                              |
| Distribuição     | executável e instalador locais gerados                                             | assinatura, instalação e recuperação ensaiadas                               |
| Dependências     | runtime sem alerta conhecido em `npm audit --omit=dev`                             | atualizar tooling com 6 alertas altos e 3 críticos sem quebra                |

Esta matriz não equivale a uma porcentagem de prontidão. A substituição exige evidência funcional e
comparação de resultados com o legado para cada área, além dos testes automatizados.

## Prontidão operacional

O projeto **não está 100% pronto para produção nem substitui integralmente o legado**. Não existe
amostra operacional que permita garantir uma porcentagem de confiabilidade. Taxa de aprovação dos
testes automatizados não é taxa de prontidão do produto.

A auditoria de 2026-10-10 não encontrou vulnerabilidade nas dependências de produção. O tooling de
desenvolvimento possui 19 alertas: 10 moderados, 6 altos e 3 críticos. A correção indicada pelo npm exige versões
principais incompatíveis de Vitest e plugins de lint. O instalador não deve ser tratado como release
produtiva antes da atualização dedicada, regressão e nova auditoria completa sem alertas altos.

O [piloto de dois celulares](../operations/piloto-whatsapp-dois-celulares.md) já observou pareamento
e entrega manual unitária entre contas próprias. A entrada transacional e o executor unitário de
resposta textual e o cardápio com mídia estão implementados, mas precisam ser observados no piloto real. Reset,
restauração de sessão, reconciliação Consumer, piloto real de IA/campanhas e recuperação completa permanecem pendentes.

A tela de atendimento possui ação explícita **Gerar QR Code e conectar**, sem campo de identificador
de loja, e mantém uma área visível para o QR antes da conexão. A sessão usa `LocalAuth` associado à
loja ativa resolvida no processo principal e é restaurada enquanto o WhatsApp a reconhecer. A tela
Configurações permite salvar/remover Gemini e OpenAI no cofre local; isso ainda não habilita chamadas
de IA. A seção separada de pedidos exige modelo, limites e habilitação explícita; o teste usa dados sintéticos.

## Empacotamento

`build/icon.ico`, confirmado pelo proprietário como o ativo oficial Void-Cla, possui somente
32×32 pixels. Para preservar o desenho sem interpolar esse contêiner, o empacotador usa
`build/icon.png` (377×377), a fonte em alta resolução do mesmo ativo, para criar o ícone Windows.
Em 30/09/2026, `npm run package` concluiu e gerou `release/win-unpacked/Painel vHUB.exe` x64.
O impedimento de tamanho do ícone foi resolvido. `npm run dist -- --publish never` gerou também
o instalador NSIS x64. O executável empacotado passou no E2E e no smoke de QR/encerramento;
assinatura e ensaio de instalação/desinstalação permanecem pendentes. Resultados e hash estão no
[registro do piloto](../operations/piloto-whatsapp-dois-celulares.md#evidências-de-2026-09-30).

## Critério de prontidão para efeitos reais

O domínio puro e os contratos estão autorizados. Conectar dados, contas ou envios reais exige:

1. D-01 a D-10 têm resposta explícita, decisor, data, parâmetros testáveis e consequências aceitas;
2. ADRs aceitos não contradizem a arquitetura e o grafo não tem relações órfãs;
3. modelo de domínio, módulos, dados, integrações, IA e segurança deixam de ser rascunhos;
4. fonte e regras financeiras têm evidência e testes de caracterização aprovados;
5. estratégia de backup, segredos, update, rollback e migração possui runbook mínimo;
6. `npm run verify` e testes de arquitetura continuam verdes após os contratos iniciais.

## Limite da validação real

O incremento O-13K aceita mensagem iniciada por contato individual e pode responder o menu textual
pela outbox local, sem retry automático. O cardápio aceita data, texto, imagem controlada e opções
editáveis. O financeiro próprio consulta a projeção somente quando a loja habilita essa função,
há telefone verificado único e origem vigente, com sessão original e expiração reconferidas.
Campanha, cobrança proativa e retenção não são habilitadas por esse fluxo. IA de pedidos depende de
configuração explícita separada. Na fonte Consumer, consulta a pasta
pública configurada, prepara o snapshot, restaura uma cópia isolada e projeta os grupos contratados
em SQLite; não acessa a base Firebird de produção.

A validação de download é efêmera: mede bytes e SHA-256 em arquivo temporário e o remove antes de
retornar. A preparação de snapshot é uma ação distinta, que guarda a cópia bruta validada no perfil
local da loja com o último arquivo e, por até sete dias, o anterior. A projeção ainda exige
reconciliação de contagens e resultados contra um snapshot Consumer real autorizado.

## Retomada recomendada

O-13Y complementa o ADR-0020 com opção de retomar individualmente ao concluir/cancelar pedido,
inicialmente desmarcada. Conflito recusa a ação inteira; atualização não libera conversas ou
pedidos anteriores. Não houve alteração de perfil real nem envio/impressão no incremento.
Uso, gates e recuperação no dono [Pedidos assistidos](../domains/pedidos-assistidos.md).

Complemento O-13X do ADR-0022: navegação por número ou solicitação curta, comandos destacados e
guarnição/salada por etapa. Reprodução completa com SQLite/reinício/IA habilitada sem chamadas
passou; não valida apresentação/entrega no aparelho. Conversa suspensa pelo erro anterior requer
retomada humana individual, sem liberação por atualização/reconexão. Nenhuma fonte financeira,
perfil real ou política de envio foi alterada. Detalhes no dono de Pedidos assistidos.

O [ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md) acrescenta escolhas
agrupadas validadas e separação dos setores no menu 2. Lista hortifruti acumula/corrige produtos
e passa por revisão/edição humana e comanda, sem garantia de disponibilidade. Alternativas antigas
agrupadas exigem separar explicitamente e republicar. Consulta própria diária já estava autorizada
na loja ativa; diagnóstico encontrou origem local não verificável, então saldo permanece protegido
até importar backup vigente. Não se habilitou Firebird vivo nem se ensaiou novo envio real.
Operação/limites pertencem a [Pedidos assistidos](../domains/pedidos-assistidos.md).

O [ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md) acrescenta comanda compacta,
prévia do mesmo documento, endereço Consumer por telefone verificado/único/origem vigente e
escolha de pagamento (não recebimento). O proprietário aprovou a impressão física anterior e
pediu ajuste pela foto; o novo layout ainda precisa de conferência no papel. Reimportar a cópia
autorizada para completar endereços antes omitidos. Não se executou envio/impressão real neste
incremento; testes usam perfis temporários. Operação pertence a [Pedidos assistidos](../domains/pedidos-assistidos.md).

O [ADR-0020](../decisions/0020-identificacao-e-gestao-humana-pedidos.md) acrescenta nome Consumer por
vínculo único ou telefone verificado, abertos/concluídos, linha do tempo e edição humana com nova
aprovação. Histórico sobrevive ao reinício, não à expiração da retenção. LIDs antigos sem associação
podem exigir nova entrada na compilação atual; Firebase não está conectado. Identificação
administrativa não autoriza financeiro por cache. Piloto no aparelho e cozinha/driver continuam
necessários; operação detalhada pertence a [Pedidos assistidos](../domains/pedidos-assistidos.md).

O [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md) corrige números de seleção
durante a montagem, persiste escolhas/observações e permite IA extratora opcional. O resumo é
determinístico; cliente confirma escolhas, loja valida e aprova antes da impressão manual. A aba
**Atendimento → Pedidos e cozinha** e o editor **Configurações → Inteligência artificial** exigem
compilação atual. Comportamento no aparelho e papel/Bematech ainda precisam de piloto;
não há produção automática, orçamento ou checkout Consumer. Dono: [Pedidos assistidos](../domains/pedidos-assistidos.md).

O complemento do ADR-0019 oferece catálogo Gemini consultado sob demanda e diagnóstico específico.
Ensaio real autorizado de 2026-10-11 confirmou resposta estruturada de um modelo usando somente
pedido sintético; não prova todas as contas/providers ou pedido completo. Configuração antiga
com chave no modelo exige escolha e salvamento explícitos, sem rotação automática. Instruções e
resultado por modelo permanecem no documento proprietário; aplicativo aberto exige reinício.

O [ADR-0018](../decisions/0018-identidade-loja-e-cardapio-estruturado.md) organiza configurações e
acrescenta identidade persistida e pratos por slots. O bot usa somente os pratos publicados do dia,
sem tratar publicação como prova de estoque. Impressão manual imprime cardápio salvo com logo e
contatos. O incremento original não era carrinho/comanda; o ADR-0019 acrescenta pedido revisado e
comanda manual. Papel/driver exigem piloto físico. A versão anterior deve ser fechada e a compilação atual reaberta.

O [ADR-0017](../decisions/0017-retomada-bot-e-telefones-consumer.md) acrescenta retomada individual
auditada e correção de principal/recados. A complementação do mesmo backup foi validada localmente,
mantendo base financeira e metadados. Perfis administrativos não exigem telefone; financeiro exige
vínculo único do número próprio e recados não autoriza. A interface exige a compilação atual;
o instalador anterior não recebe essa mudança sozinho.

O [ADR-0016](../decisions/0016-validade-consumer-e-pedidos-assistidos.md) registra a decisão de
2026-10-10. O proprietário confirmou imagem/legenda e parte do menu no celular; o novo financeiro,
monitor diário e publicação datada ainda precisam de ensaio após reiniciar o aplicativo.
Os testes usam dados sintéticos, sem enviar saldo real a celulares ou providers de IA.

O `dead:check` conserva achados preexistentes nos exports/tipos de infraestrutura Consumer e retenção;
isso impede declarar `verify` completamente verde sem uma limpeza dedicada desses contratos.

Validar pedido contextual/IA/comanda e cardápio com mídia no piloto, e reconciliar grupos Consumer.
campanhas continuam separadas; a versão manual do ADR-0040 exige seleção, teste e confirmação.
