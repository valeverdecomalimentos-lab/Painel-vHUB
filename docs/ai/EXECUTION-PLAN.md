# Plano de Execução Retomável — Painel vHUB

> Plano curto para dividir o trabalho em objetivos verificáveis e permitir retomada por outra IA.
> O plano orienta a execução; as decisões continuam nos ADRs e documentos proprietários.

## Checkpoint atual

- Data: 2026-12-12
- Fase: implementação incremental de integrações reais assistidas
- Último incremento implementado: `F4/F5 — origem e frescor de produtos e clientes Consumer`
- Último artefato produzido: código, preço e estoque identificados como dados do backup importado
- Objetivo ativo: `V2 — fortalecer o motor antes de ampliar a integração Consumer`
- Próximo objetivo menor: `testar pedido de entrega no Consumer instalado e conferir aceite, valores e duplicação`
- Código de domínio autorizado: sim, de forma incremental e com contratos/fakes antes de adapters
- Legado externo: somente leitura
- Grafo autoral: `.knowledge/project-graph.jsonl`

## Checkpoint de publicação manual Consumer — 2026-12-12

O cardápio `.xlsx` exportado foi conferido contra o backup: 516 códigos e nomes coincidem, mas os
preços no backup estão zerados. A planilha é fonte provisória de código e preço. O painel importa o
arquivo por loja e só disponibiliza manualmente pedidos completos de restaurante com entrega após
conferência explícita de taxa, prazo, pagamento, cliente, endereço, itens e total. A API registra o
evento uma vez, e a interface distingue publicação de leitura do detalhe pelo Consumer. Os testes
sintéticos passaram; aceite no Consumer instalado e disponibilidade real dos produtos permanecem
pendentes. Não criar instalador nesta fase de desenvolvimento.

Após homologar esse ciclo, planejar retenção de clientes com consentimento, fonte de vendas recente,
limites de frequência, aprovação da equipe e grupo de controle. Nenhuma mensagem de retenção é
autorizada por este checkpoint.

## Diagnóstico de retirada — 2026-12-14

Captura de teste mostrou retirada na loja com pagamento a combinar. A publicação manual vigente
somente aceita entrega do restaurante com pagamento confirmado. O painel passou a mostrar esse
bloqueio no pedido, sem atribuir a fila vazia a falha da API. Teste operacional pendente: novo pedido
de entrega, API local ativa, polling autenticado, detalhe consultado e aceite visível no Consumer.

## Checkpoint Consumer dados — 2026-12-12

O manual oficial confirma que a API do Parceiro troca pedidos e não fornece consulta de produtos,
estoque, clientes ou preços. A projeção local foi inspecionada somente por contagens: 664 produtos,
400 contatos, última origem fechada. O serviço local estava escutando em `127.0.0.1:18167` e a base
do parceiro tinha zero publicações. As telas de produtos e clientes agora mostram a data do backup e
informam que são dados importados, não leituras ao vivo. O código do produto é rotulado como código
do cadastro no backup; o `externalCode` depende de conferência na exportação oficial do cardápio.
Nenhuma venda, credencial ou dado de cliente foi alterado nessa inspeção.
O serviço local agora expõe contagens de chamadas autenticadas por rota durante a sessão para
diagnóstico. Tentativas com resposta de erro entram na contagem; isso não prova aceite pelo PDV.
`npm run verify` passou com 126 arquivos e 1.643 testes; nenhum pedido real foi publicado neste
checkpoint.

## Checkpoint F5 fila vazia — 2026-12-12

O proprietário mostrou dois pedidos preparados no vHUB, restaurante e hortifruti, ausentes da fila
do Consumer apesar das URLs e do token cadastrados. O pedido local não tem `externalCode`, preço,
taxa e total conferidos; o atendimento não chama o publicador Consumer. A comanda aceita pela fila
da impressora é independente da fila do PDV. Corrigidos os rótulos e alertas da tela para distinguir
esses efeitos, sem publicar pedido real ou alterar dados financeiros. Próximo gate: vínculo de produtos,
valores, pagamento e política de impressão com conferência antes de oferecer evento `PLC` ao PDV.
`npm run verify` passou com 126 arquivos e 1.642 testes; o dev recebeu a atualização pela recarga
do renderer. Nenhum instalador foi gerado neste incremento.

## Checkpoint WhatsApp dev — 2026-12-12

O QR real foi gerado no Electron com perfil temporário isolado, sem parear conta. A tela agora mostra
falhas de conexão no próprio bloco do QR. O adapter classifica falhas conhecidas de navegador,
perfil ocupado, permissão e rede com textos sanitizados; erro desconhecido não expõe a exceção bruta.
Falhas de preparação no processo principal também retornam mensagem segura. A sessão LocalAuth não
foi apagada ou migrada. `npm run verify` passou: 126 arquivos, 1.641 testes, arquitetura sem violação.
O dev foi iniciado para ensaio assistido; nenhum instalador novo foi gerado.
Pendente: ler QR com conta de teste própria, observar pronto/número, fechar e reabrir no mesmo perfil,
confirmar restauração sem novo QR e realizar os casos P-03 a P-08 do piloto. Não afirmar persistência
real antes desse ensaio no celular.

## Checkpoint V2-F5 API local — 2026-12-11

Data: 2026-12-11.
Objetivo concluído: API de teste iniciada/parada pelo painel, restrita a `127.0.0.1:18167`.
O operador copia as quatro URLs separadas e vê a última chamada autenticada sem expor token em log.
Evidências: testes de token ausente, porta ocupada, consultas com e sem credencial, troca de loja,
fila vazia, detalhe inexistente, parada e reabertura. Exemplo oficial do fornecedor confirma
`GET /api/Order/{orderId}`; a URL base cadastrada precisa ser conferida no Consumer instalado.
Validações: `npm run verify` aprovado com 126 arquivos e 1.638 testes; formatação, lint,
tipos, arquitetura e Knip aprovados. `npm run dist -- --publish never` gerou o instalador
NSIS local `Painel-vHUB-0.1.3-x64.exe`; 34 testes E2E no Electron aprovados.
Nenhum pedido real foi enviado.
Decisões abertas: Consumer e vHUB devem rodar no mesmo computador para o modo local. Compatibilidade
da versão instalada, identidade legal/logo, publicação de pedido real e impressão ainda não aceitas.
Próximo objetivo menor: testar “Validar e Salvar” no Consumer e o horário autenticado no painel;
então resolver o vínculo comercial antes de publicar uma venda.
Arquivos alterados: serviço local, IPC, tela, testes, documentação e grafo.

## Checkpoint V2-F5 token — 2026-12-11

Complemento de 11/12/2026: captura do Consumer Rede (CLIENTE) 16.0.3.7 recebida. A tela pede
nome do parceiro, CNPJ, razão social, URL da logo, token e quatro URLs GET/POST. Matriz de campos
e estado em `apiconsumer.md`; painel mostra os campos ainda indisponíveis sem sugerir URLs falsas.
O botão “Validar e Salvar” e a fila real continuam sem ensaio. Nome do cliente e abertura de pedido
no PDV exigem publicação de detalhe completo, aceite no Consumer e conferência operacional.

Data: 2026-12-11.
Objetivo concluído: emissão única de token do parceiro por loja ativa na seção Consumer do painel,
com retorno pela ponte IPC validada. Token aparece somente na emissão; o banco guarda o verificador.
Evidências: teste de duas lojas, reabertura e emissão concorrente na mesma loja. A transação recusa
segunda emissão ativa, preservando o primeiro token. A tela informa que o serviço ainda está fechado.
Validações: `npm run verify` passou com 125 arquivos e 1.634 testes; tipos, lint, arquitetura e Knip
aprovados. Grafo de dependências regenerado; nenhum token real foi emitido neste trabalho.
Decisões abertas: transporte e exposição do servidor, licença/capacidade da instalação, vínculo
com pedido assistido, regras comerciais e impressão dependem dos gates F5/F6 e homologação real.
Próximo objetivo menor: projetar a liberação de pedido com códigos e valores conferidos, sem
publicação automática até fixar as regras comerciais e o responsável por cada efeito.
Arquivos alterados: contrato, IPC, persistência da credencial existente, tela Consumer, testes e estado.

## Checkpoint V2-F5 — 2026-12-11

Data: 2026-12-11.
Objetivo concluído: composição local das quatro operações da API do Parceiro com repositórios
SQLite e simulador HTTP sintético, sem abrir o serviço no aplicativo.
Evidências: publicação e evento duráveis, polling repetido com mesmos IDs, detalhe por loja,
status duplicado e regressivo, ODR atendido, credencial revogada e reabertura da base. Campo
interno `sequencia` retirado da resposta pública; falhas conhecidas traduzidas em 404/409.
Validações: `npm run verify` passou na repetição, com 125 arquivos e 1.631 testes; formatação,
lint, tipos, arquitetura e Knip aprovados. A primeira execução teve 1 timeout de 5 segundos em
teste anterior do cofre Consumer sob carga; o arquivo isolado passou com 14 testes antes da
repetição integral. Grafo de dependências regenerado.
Decisões abertas: ativação, rede, licença/capacidade, parâmetros efetivos e comportamento da
versão instalada exigem ensaio com Consumer real. Nenhuma credencial ou pedido real foi usado.
Próximo objetivo menor: preparar diagnóstico e ativação segura, preservando serviço fechado até
os gates F6; ensaiar o protocolo no PDV quando houver capacidade disponível.
Arquivos alterados: composição, erros tipados, simulador e documentos de estado F5.

## Como retomar

1. Ler `AGENTS.md`, `CLAUDE.md` e `docs/ai/PROJECT-CONTEXT.md`.
2. Ler este checkpoint e verificar o status do Git antes de editar.
3. Ler o documento proprietário do objetivo ativo e seus insumos.
4. Procurar artefato equivalente antes de criar outro.
5. Executar o objetivo menor mais próximo que não tenha gatilho do §98.
6. Validar o artefato, atualizar este checkpoint e o grafo.
7. Parar ao concluir o objetivo menor; não acumular mudanças sem checkpoint.

## Checkpoint V2-F1 — 2026-12-05

Data: 2026-12-05.
Objetivo concluído: proteção do contexto entregue pelo executor e bloqueio da instância após
falha de reversão no núcleo SQLite. Plano de fundação F0–F6 em `apiconsumer.md`.
Evidências: testes novos reproduziram escrita tardia e classificação incorreta antes da correção;
contratos públicos, schema e políticas permanecem compatíveis. Alterações locais anteriores preservadas.
Validações: 25 testes direcionados aprovados; `npm run verify` aprovado, com 109 arquivos/1417 testes.
Formatação, lint, tipos, arquitetura (353 módulos/1321 dependências) e Knip aprovados; oito hints
preexistentes de configuração não bloqueiam. Revisão dedicada sem bloqueios; ressalvas registradas
na fundação F2/F3. Grafo DOT regenerado; 179 entidades/427 relações, sem duplicatas ou referências
ausentes; build aprovado e diff sem erro de whitespace. Consulta ao CI pelo GitHub MCP retornou 404;
sem validação remota. Sem novo E2E, commit ou publicação.
Decisões abertas: exposição HTTP, token/rotação, regra de venda exportável e leitura viva continuam
nos gates próprios; nenhuma delas é necessária para F1. Limites restantes registrados no dono da persistência.
Próximo objetivo menor: F2, com falhas de rollback nos adapters auxiliares e fechamento durante fila ativa.
Arquivos alterados: executor/contexto SQLite, regressões, plano Consumer, dono da persistência,
contexto/checkpoint e grafo. Sem envio, impressão física, credencial ou acesso ao Consumer de produção.

## Checkpoint V2-F2/F4/contratos F5 — 2026-12-09

Ciclo SQLite com recuperação compartilhada, drenagem e admissão limitada; reserva protegida
para recusa/intervenção e barreira de proatividade do ADR-0044. Seleção de fonte por finalidade,
loja, origem, schema, data e identidade revalida antes/depois de espera, inclusive validador
assíncrono. Contratos runtime do polling, detalhe, ODR e status existem com fixtures sintéticas.

`npm run verify` passou: 120 arquivos, 1.620 testes, 376 módulos e 1.414 dependências sem
violação. Knip mostrou oito sugestões de configuração preexistentes. Carga sintética de 1.536
transações sem perda/repetição, com resultado em `docs/operations/carga-motor-sqlite.md`.
Build e 34 testes Electron E2E passaram em 09/12/2026, com interface, quatro abas,
acessibilidade, pedidos e configuração operacional sem efeitos externos reais.
O seletor ainda não está composto com fontes reais. A API do Parceiro ainda não publica pedidos
nem atende HTTP. Sem Premium, o fornecedor não permite testar a fila no PDV; essa limitação
não impede implementação e simulador local, mas impede afirmar homologação real.

## Checkpoint V2-F1A — 2026-12-06

Data: 2026-12-06.
Objetivo concluído: combinações individuais, orientação natural, novos pedidos separados e
impressão automática opcional do ADR-0042; abas Cozinha, Conferência, Rascunhos e Histórico.
Evidências: correções reproduzidas antes dos fixes incluem perda de negação, perda de escolhas
ao dividir grupo, IA reduzindo combinações ou contornando esclarecimento, novo contexto cancelado
por menu expirado e recebimento indevido após dúvida. Pendência agora persiste no reinício e bloqueia
recebimento/produção até resolução explícita. Os módulos de domínio, aplicação, persistência,
impressão e interface permanecem separados; contingência depende da capacidade e autorização.
Validações: `npm run verify` aprovado com 113 arquivos/1484 testes; formatação, lint, tipos,
arquitetura (364 módulos/1383 dependências) e Knip aprovados. Build e oito E2E Electron aprovados,
incluindo quatro abas, aprovação, edição, recarga, cancelamento, identidade e ponte sandboxada.
Revisões independentes encerraram os bloqueios reproduzidos; sem bloqueios conhecidos no escopo.
Grafo DOT regenerado; grafo autoral com 186 entidades/439 relações, sem duplicatas ou referências
ausentes. Diff sem erro de whitespace. As oito sugestões preexistentes do Knip não bloqueiam;
avisos de anotação de dependência no build não alteraram o resultado.
Decisões abertas: nenhuma para este incremento. Piloto no WhatsApp e no papel continua necessário;
API oficial WhatsApp e integração Consumer completa seguem no plano, sem ativação por esta entrega.
Próximo objetivo menor: F2 — revisar reversões dos adapters auxiliares e encerramento com fila ativa,
com testes de recuperação antes de ampliar integrações externas.
Arquivos alterados: montagem de quentinhas, orquestração/continuidade, contrato aditivo de pendência,
filtro de conferência, regressões de domínio/aplicação/E2E, donos, ADR-0042, contexto/checkpoints e grafos.
Nenhum envio, impressão física, credencial ou acesso ao Consumer de produção foi realizado.

## Objetivos pequenos

| ID     | Objetivo                                        | Saída principal                                             | Estado                                                                                                          |
| ------ | ----------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| O-00   | Preparar contexto e ferramentas                 | contexto, Serena, RepoWise e MCP portáveis                  | concluído                                                                                                       |
| O-01   | Consolidar Discovery                            | `docs/00-DISCOVERY-REPORT.md`                               | concluído                                                                                                       |
| O-01A  | Registrar tecnologia                            | `docs/01-TECHNOLOGY-DECISION.md`                            | concluído                                                                                                       |
| O-02   | Definir arquitetura alvo                        | `docs/02-TARGET-ARCHITECTURE.md`                            | concluído                                                                                                       |
| O-02A  | Registrar decisões bloqueadoras                 | `docs/ai/DECISION-REGISTER.md`                              | concluído: respostas do proprietário registradas em 2026-09-27                                                  |
| O-02B  | Consolidar decisões confirmadas                 | ADRs e grafo                                                | concluído: D-01 a D-10 aceitas e ADR-0015 registra o atendimento                                                |
| O-02C1 | Caracterizar fonte Consumer                     | regras de Drive e fallback Firebird                         | concluído: baseline real documentado sem abrir backup ou fixar link de cliente                                  |
| O-02C2 | Caracterizar retenção                           | sinais, evidências e autoridade da IA                       | concluído: oportunidades separadas de consentimento e envio                                                     |
| O-03   | Definir domínios e linguagem                    | `docs/03-DOMAIN-MODEL.md`                                   | concluído; autorizado para implementação incremental                                                            |
| O-04   | Fechar fronteiras de módulos                    | `docs/04-MODULE-BOUNDARIES.md`                              | concluído; portas serão versionadas por incremento                                                              |
| O-05   | Definir dados e migrations                      | `docs/05-DATA-ARCHITECTURE.md`                              | concluído para fundação; migrations destrutivas continuam bloqueadas                                            |
| O-06   | Definir integrações e adapters                  | `docs/06-INTEGRATION-ARCHITECTURE.md`                       | concluído para contratos e fakes                                                                                |
| O-07   | Definir IA e atendimento                        | `docs/07-AI-ARCHITECTURE.md`                                | concluído: menu, ferramentas, Gemini/OpenAI, fallback e handoff aceitos                                         |
| O-08   | Revisar ferramentas de contexto                 | `docs/mcp/08-MCP-ARCHITECTURE.md`                           | concluído                                                                                                       |
| O-09   | Fechar segurança e privacidade                  | `docs/09-SECURITY-ARCHITECTURE.md`                          | concluído para fundação; runbooks permanecem requisito de produção                                              |
| O-10   | Definir update e distribuição                   | `docs/10-UPDATE-ARCHITECTURE.md`                            | concluído; publicação depende de certificado e endpoint                                                         |
| O-11   | Definir migração por ondas                      | `docs/11-MIGRATION-PLAN.md`                                 | concluído para ensaios não produtivos                                                                           |
| O-12   | Registrar ADRs faltantes                        | `docs/decisions/NNNN-*.md`                                  | concluído: decisões D-01 a D-10 e atendimento personalizado registrados                                         |
| O-13   | Implementar fundação                            | código modular + contratos + testes                         | em progresso: kernel, IPC, shell e primeiro domínio puro implementados                                          |
| O-13A  | Otimizar qualidade de entrega                   | CI Windows sem download redundante                          | concluído: E2E lança Electron instalado por `npm ci`                                                            |
| O-13B  | Evoluir shell visual                            | telas navegáveis sem dados operacionais                     | concluído: conteúdo de preparação por área e rodapé vHUB                                                        |
| O-13C  | Pré-visualizar identidade                       | nome da loja controlado localmente                          | concluído: nome reflete no shell sem persistência, segredo ou configuração operacional                          |
| O-13D  | Pré-visualizar paleta                           | paleta de destaque controlada localmente                    | concluído: opções pré-validadas refletem no shell sem persistência ou alteração da marca vHUB                   |
| O-13E  | Expor preparação operacional                    | resumo somente leitura e regras D-01                        | concluído: identidade local e limites operacionais visíveis, sem contexto ou troca real                         |
| O-13F  | Acessibilidade e E2E atuais                     | atalho de conteúdo, foco e bundle fresco                    | concluído: navegação por teclado sem dados ou IPC; E2E compila antes de executar                                |
| O-13G  | Iniciar atendimento no domínio                  | menu, gate, conversa e política de estoque                  | concluído: opt-out/idempotência precedem menu; estoque exige evidência ativa e vigente                          |
| O-13H  | Contratar entrada e persistência                | schemas e ports versionados                                 | concluído: payload externo validado e nenhum fake integra o código de produção                                  |
| O-13I  | Orquestrar recepção transacional                | reserva, supressão, conversa e outbox                       | concluído: fluxo testado com dados sintéticos restritos aos testes                                              |
| O-13I1 | Preferências por finalidade                     | opt-out granular e confirmação                              | concluído: divulgação, retenção, cobrança cordial ou todas as mensagens proativas                               |
| O-13J  | Persistir atendimento e outbox                  | SQLite, migration e transação local                         | concluído para resposta reativa: schema v2, reserva, comprovante, retenção e recuperação conservadora           |
| O-13J1 | Limitar memória e uso de IA                     | contexto mínimo, contador e orçamento                       | implementado para pedidos: contexto mínimo, limite de saída e contador persistido; orçamento monetário pendente |
| O-13K0 | Validar integrações reais                       | QR/status/envio manual + diagnóstico fonte                  | em progresso: pareamento e envio manual aprovados; reset e restauração pendentes                                |
| O-13K  | Conectar entrada do WhatsApp                    | eventos recebidos no fluxo transacional                     | implementado e coberto por testes; aguarda piloto assistido com as duas contas próprias                         |
| O-13L  | Importar snapshot Consumer                      | download, staging e snapshot transacional                   | implementados: extração dos 12 grupos, projeção, origem e monitor diário; pende reconciliação real              |
| O-13M  | Empacotar instalador Windows                    | `win-unpacked`, NSIS e assinatura                           | parcial: NSIS gerado localmente; executável passou E2E e QR real; pendem assinatura e ensaio de instalação      |
| O-13N  | Configurar credenciais de IA                    | cofre local Gemini/OpenAI e interface                       | cofre, adapters e teste sintético de pedidos implementados; piloto real dos providers pendente                  |
| O-13O  | Corrigir ergonomia da sessão QR                 | sessão da loja ativa sem campo de loja                      | concluído: QR não depende do renderer; contexto local deriva identidade opaca por loja ativa                    |
| O-13P  | Caracterizar campanhas do legado                | seleção, teste e confirmação individual                     | concluído: promoção preservará wizard; cobrança coletiva permanece rejeitada; implementação depende de outbox   |
| O-13Q  | Corrigir auditoria de dependências              | Electron e transitivas sem alerta alto                      | pendente: `npm audit` de 2026-10-04 encontrou 9 alertas altos; exige atualização e regressão em fatia própria   |
| O-13R  | Organizar identidade e catálogo diário          | perfil SQLite, slots e impressão manual                     | implementado; driver físico e comanda de produção não validados                                                 |
| O-13S  | Montar pedido contextual e comanda              | rascunho SQLite, IA e revisão humana                        | implementado e validado por testes; piloto WhatsApp/API/driver e catálogo comercial completo pendentes          |
| O-13T  | Selecionar modelos e diagnosticar IA            | catálogo Gemini explícito e falhas tipadas                  | implementado; ensaio real sintético confirmou um modelo, não o atendimento completo                             |
| O-13U  | Identificar e gerir pedidos humanamente         | identidade, edição e concluídos com histórico               | implementado; testes SQLite/interface/Electron aprovados, piloto no aparelho e cozinha pendentes                |
| O-13V  | Refinar comanda e dados de entrega              | prévia exata, endereço verificado, forma escolhida          | implementado; testes aprovados, novo layout ainda exige conferência no papel                                    |
| O-13W  | Agilizar pedidos e separar hortifruti           | alternativas, escolhas combinadas e lista revisada          | implementado; testes/interface aprovados, oferta antiga exige republicação e piloto com origem vigente          |
| O-13X  | Simplificar navegação do atendimento            | número/texto, perguntas separadas e comandos claros         | implementado; reprodução com SQLite/reinício aprovada, conversa anteriormente pausada exige retomada individual |
| O-13Y  | Encerrar atendimento e retomar bot              | opção confirmada junto da conclusão/cancelamento            | implementado; SQLite/interface/Electron aprovados, sem liberação retroativa e aguardando piloto no aparelho     |
| O-13AC | Aceitar pedido livre e reduzir perguntas        | texto original, solicitação inicial e etapas curtas         | implementado; preservação e gates testados, piloto no aparelho e impressão física pendentes                     |
| O-13AD | Traduzir pedidos sem inventar fatos             | original e apresentação limitada, domínio valida propostas  | implementado; gates e erro mantêm fluxo local; piloto Gemini/local pendente                                     |
| O-13AE | Pausar por resposta direta da equipe            | dez minutos renováveis, PN/LID e geração persistidos        | implementado; concorrência, expiração, shutdown e reinício testados; piloto pendente                            |
| O-13AF | Naturalizar linguagem ao cliente                | mensagens claras sem backend/IA/revisão humana              | implementado; gates financeiros/comerciais preservados, textos configurados não regravados                      |
| O-13AG | Salvar e trocar impressora da loja              | fila explícita opcional, compatibilidade e recusa segura    | implementado; falta ensaio físico da fila/driver/papel da loja                                                  |
| O-13AH | Distinguir clientes, perfis e pedidos           | cartões, seleção, blocos e cores semânticas com rótulos     | implementado; conferir novo visual com dados da loja                                                            |
| O-13AO | Atualizar Consumer e imprimir rascunho          | abertura com backup salvo, endereço e via de rascunho       | implementado; falta ensaio com backup/credencial autorizados e papel real                                       |
| O-13AI | Consultar financeiro próprio com backup manual  | origem nativa, telefone único e últimas dez compras         | implementado; backup vigente importado, consulta no aparelho e reconciliação de valores pendentes               |
| O-13AJ | Resumir compras e detalhar por posição          | ticket/data, seleção de 1 a 10 e contexto durável           | implementado; testes aprovados, roteiro no aparelho e conferência dos valores pendentes                         |
| O-13AK | Selecionar cadastro financeiro mais recente     | excluir inativos e selecionar DATAINSERT comprovado         | implementado; consultas internas aprovadas, ensaio no aparelho pendente                                         |
| O-13AL | Preservar pratos ativos na resposta do cardápio | nomes/números ativos, compactação e resposta única em texto | implementado; testes de exibição e seleção aprovados, ensaio no WhatsApp pendente                               |
| O-13AM | Liberar incompletos e agrupar escolhas          | aprovação humana com pendências e parser local/IA           | implementado; testes aprovados, piloto de telefone/papel pendente                                               |
| O-13AN | Encurtar delivery de quentinhas                 | quantidade direta, entrega/retirada e declaração de troco   | implementado; testes aprovados, piloto no celular e papel pendente                                              |

O-13AP acrescenta o recebimento na prévia, aviso de produção e cartões/modais do ADR-0036;
implementado e validado localmente, com piloto no celular, papel e alerta Windows pendente.

As decisões e documentos exigidos pelo §105 estão concluídos. Implementação segue em fatias verticais:
domínio puro, contratos, fakes, aplicação, infraestrutura e interface, com validação em cada etapa.

## Critério de conclusão de cada objetivo

Um objetivo só muda para `concluído` quando possui:

- escopo e não escopo claros;
- entradas rastreáveis e dono documental único;
- alternativas e consequências quando houver decisão;
- fluxos, contratos ou limites testáveis;
- riscos e lacunas explícitos;
- referência no grafo autoral;
- validação proporcional e `git diff --check` limpo.

## Correção de retomada e telefones — 2026-10-10

Implementada retomada individual com confirmação, auditoria, controle concorrente e bloqueio de
entradas anteriores em fila. Implementada extração dos telefones principal/recados separados do
celular e perfil administrativo por ID. Schema da projeção SQLite Consumer v3 complementa somente os campos omitidos,
sem reescrever registros originais nem renovar a data de backup. O ensaio local reextraiu os doze
grupos da cópia autorizada e confirmou invariância da base e dos metadados. Nenhum dado real de
cliente entrou no repositório ou foi enviado a provedor de IA.

Decisão: [ADR-0017](../decisions/0017-retomada-bot-e-telefones-consumer.md). Reconciliação financeira
com o legado, pedidos estruturados, IA e campanhas continuam pendentes. `dead:check` mantém achados
preexistentes; não declarar `verify` verde enquanto houver esse bloqueio.

Validação: 53 arquivos e 451 testes unitários/integração aprovados; build e 12 testes Electron E2E
aprovados, incluindo retomada pela ponte real sem gerar saída. Formatação, lint, tipos e arquitetura
aprovados. Grafo regenerado; grafo autoral com 101 entidades, 199 relações e zero órfãs.
`verify` para em `dead:check` nos seis exports e nove tipos preexistentes não utilizados.

A retomada foi aplicada somente à conversa de teste autorizada, com auditoria. Outras conversas,
contagens de eventos, preferências e outbox foram preservadas; nenhum envio foi disparado.
O aplicativo já aberto precisa ser reiniciado para carregar a nova interface e os novos leitores.

## Identidade e cardápio organizado — 2026-10-11

Concluído O-13R: perfil por loja com logo/contatos/paleta/papel, configurações agrupadas,
catálogo diário com slots editáveis e prévia/impressão manual do cardápio salvo. O bot usa somente
os pratos publicados na data, com salada incluída e guarnição conforme o prato. Não se criou
carrinho, chamada de IA, confirmação automática ou comanda de produção. Fontes de dados, credenciais,
sessões e políticas financeiras/proativas permanecem sem novas permissões.

Validação: 61 arquivos e 503 testes aprovados; build e 15 Electron E2E aprovados. E2E cobre logo PNG
exibível, perfil e slots após reload, janela de 750 px sem corte e acessibilidade das telas novas.
Formatação, lint, tipos e arquitetura aprovados; DOT regenerado e `git diff --check` limpo.
Grafo autoral: 105 entidades, 209 relações, zero órfãs. Revisão §70: aprovada com ressalvas documentadas.
`npm run verify` passou os gates iniciais e parou no Knip preexistente: 6 exports e 9 tipos Consumer/retenção,
sem novos achados. A suíte foi executada separadamente; não declarar o `verify` integral verde.

Nenhuma mensagem ou impressão física foi executada. Logos/perfis usados nos testes foram sintéticos
em perfis temporários isolados. Driver/Bematech, decodificação raster completa e limpeza de mídias
continuam limitações explícitas. Próximo ensaio: publicar oferta real de hoje, validar resposta pelo
menu e conferir impressão manual no driver/equipamento, mantendo confirmação humana dos pedidos.
Donos e limites: [ADR-0018](../decisions/0018-identidade-loja-e-cardapio-estruturado.md) e
[Identidade da loja](../domains/identidade-loja.md).

## Pedido contextual, IA e comanda — 2026-10-11

Implementado O-13S: a seleção numérica respeita a etapa do pedido, sem reenviar cardápio ao escolher
prato/quantidade. Rascunho, observações, conversa e resposta usam a transação existente; duplicata,
revisão stale, retomada e rollback possuem testes com SQLite real. O resumo preserva anotações
como “sem feijão”/“feijão separado” e aparece em Atendimento → Pedidos e cozinha. CONFIRMAR encaminha
à revisão; a loja valida preço/disponibilidade/entrega antes de aprovar e imprimir manualmente.

IA opcional por configuração explícita, com Gemini padrão, OpenAI ou servidor local compatível.
Modelo/contexto/limites são editáveis; tentativas têm reserva persistida. Saída estruturada é
validada pelo domínio, sem preço inventado, acesso financeiro ou autoridade de confirmação.
Local usa somente loopback literal, sem chave ou fallback para nuvem; servidor/modelo baixado
precisam ser preparados pelo operador. Falha de IA mantém o atendimento por etapas.

Validação final: 70 arquivos e 564 testes unitários/integração aprovados; build e 18 Electron E2E
aprovados. Provider tem 13 testes, inclusive cancelamento do leitor rejeitado sem expor erro bruto.
Formatação, lint, tipos e arquitetura aprovados (208 módulos, 641 dependências, zero violações).
Grafo autoral: 109 entidades, 220 relações e zero órfãs. Revisão §70: aprovada com ressalvas, sem
bloqueio novo. `verify` integral continua bloqueado no Knip preexistente: 6 exports e 9 tipos
Consumer/retenção; a suíte foi executada separadamente.

Não houve chamada de API real, envio WhatsApp ou impressão física neste incremento. Não se alterou
Consumer, credenciais/sessão, política financeira ou envio proativo. Bebidas, kg, sabores, preços
e edição humana linha a linha continuam fora da estrutura comercial completa; extras dependem
das observações e conferência humana. Loopback não prova que um servidor externo esteja offline.
Não declarar paridade integral com o legado nem cozinha/conta de API validadas por testes sintéticos.

Próximo ensaio: reiniciar na compilação atual, publicar os pratos de hoje, configurar/testar Gemini,
percorrer menu → prato → escolhas → CONFIRMAR e aprovar/imprimir com a loja. Conversa em handoff
exige retomada individual antes de novo teste. Donos e limites: [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md)
e [Pedidos assistidos](../domains/pedidos-assistidos.md).

## Modelos Gemini e diagnóstico — 2026-10-11

Implementado O-13T: diagnóstico confirmou chave no campo modelo. O leitor oculta esse valor e
desabilita IA em memória; não reescreve configuração nem gira/remove credenciais. Operador precisa
escolher modelo, habilitar quando apropriado e salvar explicitamente. A lista consulta Google
somente sob comando, sem geração ou WhatsApp; o teste usa configuração salva e reserva durável.
Falhas de modelo/chave/cota/tempo/schema/bloqueio agora têm mensagens específicas sanitizadas.
Não há escolha, retry ou habilitação automática. A porta local e os gates humanos permanecem.

Ensaio real autorizado usou chave do arquivo ignorado de teste e apenas pedido sintético.
Confirmou catálogo e geração estruturada; nenhuma mensagem WhatsApp, impressão ou dado de cliente
foi enviado. Resultado por modelo e limites: [Pedidos assistidos](../domains/pedidos-assistidos.md).
Disponibilidade de uma chamada não garante todas as contas/modelos nem o ciclo de atendimento.

Validação: 73 arquivos e 588 testes unitários/integração; build e 19 Electron E2E aprovados.
Arquitetura: 216 módulos, 673 dependências, zero violações. Formatação, lint e tipos aprovados;
revisão §70 aprovada com ressalvas, sem bloqueio novo. `verify` passou os gates iniciais e parou
no Knip preexistente: 6 exports e 9 tipos Consumer/retenção, sem novos achados. Suíte executada
separadamente; não declarar `verify` integral verde. `git diff --check` limpo.
Grafo autoral: 111 entidades, 223 relações e zero órfãs; DOT regenerado.

Próximo ensaio: reiniciar compilação atual, consultar catálogo, selecionar/salvar/testar Gemini
e percorrer pedido no WhatsApp até revisão da loja, sem dispensar piloto físico. O instalador
anterior não atualiza sozinho. Decisão: complemento do [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md).

## Identificação e gestão humana — 2026-10-11

Implementado O-13U: rótulos administrativos usam nome Consumer por vínculo único ou telefone exato
verificado. LID permanece chave interna, sem ser apresentado como telefone. Associação mínima
observada persiste por loja; LIDs antigos podem exigir nova entrada na compilação atual. Firebase
não foi conectado e identificação por cache não altera autorização financeira da sessão.

Pedidos aprovados permanecem em aberto até conclusão humana confirmada. Concluídos/cancelados têm
aba própria sem exclusão. Edição corrige refeições/quantidades/opções/observações/modalidade/endereço,
exige motivo/conferência, suspende bot e invalida aprovação. Snapshot, histórico, auditoria e pausa
confirmam/revertem juntos. Resposta reativa pendente anterior é substituída; preferência/supressão
permanecem. Envio/impressão em andamento, revisão stale e outro pedido ativo recusam alteração.

Validação: 76 arquivos e 611 testes unitários/integração aprovados; build e 20 Electron E2E aprovados.
E2E usa ponte sandboxada real e reload para verificar telefone, edição, aprovação, conclusão e
histórico sem envio. Teste antigo de identidade foi sincronizado com a habilitação do formulário,
sem reduzir suas assertions. Grafo autoral: 115 entidades, 233 relações, zero órfãs/duplicadas; DOT regenerado.
Formatação, lint, tipos e arquitetura aprovados: 230 módulos, 729 dependências e zero violações.
`verify` passou esses gates e parou no Knip preexistente (6 exports e 9 tipos Consumer/retenção),
sem novos achados. A suíte foi executada separadamente; não declarar `verify` integral verde.
Revisão §70 aprovada com ressalvas, sem bloqueio novo; documentos/grafo conferidos e
`git diff --check` limpo. Piloto físico e o Knip preexistente permanecem fora da aceitação global.

Nenhuma API real, mensagem WhatsApp, impressão física ou alteração do perfil real foi executada
neste incremento. Não se reescreveu Consumer, credencial ou sessão. Histórico usa retenção do pedido,
não armazenamento perpétuo. Instalação antiga não recebe a mudança sozinha; fechar e reabrir a
compilação atual. Limites comerciais (kg, sabores, bebidas e preços) e driver físico ainda exigem
evolução/piloto. Donos: [ADR-0020](../decisions/0020-identificacao-e-gestao-humana-pedidos.md) e
[Pedidos assistidos](../domains/pedidos-assistidos.md).

## Comanda e dados de entrega — 2026-10-12

Implementado O-13V: comanda própria da cozinha reduz logo/cabeçalho, omite IDs técnicos e separa
campos com títulos em negrito e caixas ATENÇÃO para observações. Prévia mostra o mesmo documento
aprovado salvo usado na impressão manual, em frame sandboxado; cardápio permanece outro documento.
Novos pedidos coletam PIX/débito/crédito/dinheiro como intenção, sem recebimento ou operação financeira.

Extração Consumer inclui endereço do contato caracterizado no legado somente leitura. Sidecar
completa campo ausente sem regravar base/financeiro/origem. Reaproveitamento requer telefone atual
único, backup até 48h, mesma loja/sessão e revisão reconferida. Sem origem confiável pergunta endereço.
Mudança entre resumo e confirmação exige nova conferência; indisponibilidade retoma pergunta.
Falha registra código sanitizado. Texto final excedente preserva dados e faz handoff; avisos sem
endereço não herdam TTL/sessão vencidos. Endereço/forma seguem retenção atual e não vão à IA.

Validação: 79 arquivos e 650 testes unitários/integração aprovados; build e 20 Electron E2E aprovados.
E2E confere documento real sandboxado, campos em negrito, observações e pagamento após reload,
sem WhatsApp ou impressão. Lint, tipos e arquitetura passaram: 241 módulos, 775 dependências,
zero violações. Revisão §70 aprovada com ressalvas, sem bloqueio novo; três achados corrigidos
com regressão de diagnóstico, tamanho da resposta e aviso genérico após vencimento.
Grafo autoral: 119 entidades, 244 relações, zero órfãs/duplicadas; DOT regenerado.
`verify` passou formatação, lint, tipos e arquitetura e parou no Knip preexistente: 6 exports
e 9 tipos Consumer/retenção, sem achado novo. A suíte foi executada separadamente; não declarar
`verify` integral verde. `git diff --check` limpo. Prévia sintética conferida visualmente no Electron.

Proprietário aprovou impressão anterior e forneceu foto; novo layout não foi impresso fisicamente
neste incremento. Não acessamos API/segredo/sessão/perfil real nem abrimos Consumer de produção.
Reimportação real e conferência no papel são próximos ensaios. Decisão/dono:
[ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md) e
[Pedidos assistidos](../domains/pedidos-assistidos.md).

## Escolhas dinâmicas e hortifruti — 2026-10-12

Implementado O-13W: cada guarnição/salada tem campo independente, adicionar/remover e separação
explícita dos agrupamentos antigos. Publicação/snapshot em andamento não são reescritos. Quantidade
e formato, além de duas escolhas, podem vir juntos; nomes abreviados exigem correspondência única.
Detalhes não consumidos são preservados localmente; ambiguidade, múltiplas quantidades/formatos,
negação coordenada ou anotação excedente fazem handoff sem preenchimento parcial. Restrição médica
é conferida inclusive antes do setor. Notas anteriores não são sobrescritas no limite de tamanho.

Menu 2 pergunta restaurante/hortifruti. Lista de produtos/quantidades acumula, evita repetição e
aceita correção explícita LISTA:, inclusive depois da primeira lista completa. Modalidade/endereço,
pagamento, confirmação/revisão humana, edição/histórico/conclusão e comanda reusam a persistência.
Não requer cardápio de refeições vigente para hortifruti e não altera Consumer nem reserva estoque.
Consulta de produto prepara somente nomes públicos de catálogo com origem até48h, reconfere revisão
e expiração, não modifica a lista nem garante estoque. Erros contêm somente código sanitizado.

Consulta própria diária já estava habilitada na loja ativa. Diagnóstico somente leitura confirmou
origem local não verificável; saldo continua bloqueado até backup datado vigente. Conexão Firebird
não prova frescor e leitura viva não foi habilitada. Nenhuma configuração/perfil real foi modificada.

Validação: 82 arquivos e 694 testes unitários/integração aprovados; build e 21 Electron E2E aprovados.
E2E confere campos individuais, edição/revisão/preview hortifruti e linhas preservadas em frame
sandboxado, sem envio ou impressão física. Prévia sintética conferida visualmente. Lint/tipos/arquitetura
aprovados (251 módulos, 825 dependências, zero violações). Grafo autoral: 123 entidades, 255 relações,
zero órfãs/isoladas/duplicadas; DOT regenerado. Verificação integral permanece limitada pelo Knip
preexistente (6 exports e 9 tipos Consumer/retenção), sem novos achados; suíte executada separadamente.
`verify` passou formatação, lint, tipos e arquitetura antes desse bloqueio. Revisão dedicada §70
aprovada com ressalvas documentadas, sem bloqueio remanescente do incremento; `git diff --check` limpo.

Não houve chamada de API real, envio WhatsApp, impressão física, alteração de credenciais/sessão
ou acesso ao Firebird de produção. Legado permanece somente leitura. Reabrir compilação atual,
separar/republicar alternativas, conferir origem Consumer válida e testar no aparelho/papel.
Não declarar paridade comercial integral, estoque atual ou checkout precificado. Decisão/dono:
[ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md) e
[Pedidos assistidos](../domains/pedidos-assistidos.md).

## Navegação simples e mensagens WhatsApp — 2026-10-12

Implementado O-13X após relato prato3 → 1EX → batata com handoff indevido. A evidência contava batata
também em Purê de Batata, embora o parser selecionasse o prefixo Batata frita. Resolvedor comum agora
mantém exato, prefixo único e trecho significativo único para parser, etapas e IA. Nome/preparo do
prato não escolhe acompanhamento incidental. Agrupamentos ou/e/vírgula não inferem partes; duas
alternativas de mesmo prefixo pedem escolha novamente sem pausar o atendimento.

Menu explica teclado numérico e aceita solicitações curtas. Mensagens usam marcação WhatsApp,
uma alternativa por linha e distância entre blocos. Padrão pergunta guarnição e depois salada,
preservando texto combinado e G/S opcionais. Quantidade destaca 1QT; EX/RF ficam simplificados.
Números também servem para formato, continuar/adicionar item, modalidade, pagamento e confirmação;
nomes/comandos anteriores continuam. Entrega numérica reutiliza a mesma consulta de endereço com
PN/origem/CAS/TTL/sessão; formatação não altera esse metadado nem o documento impresso.

Escolhas diretas reconhecidas não exigem chamada IA mesmo com provedor habilitado. Pedido complexo
conserva porta opcional governada e gates de observação/restrição/limites. Ninguém foi retomado
automaticamente; mão humana, supressão, financeiro e política de envio continuam preservados.

Validação: 83 arquivos e 722 testes unitários/integração aprovados, build e 21 Electron E2E aprovados.
Reprodução numérica e textual chega à revisão com1EX/Batata frita/Salada Verde, após reinício, sem API.
Lint/tipos/arquitetura aprovados:254 módulos,844 dependências, zero violações. Grafo autoral:125 entidades,
262 relações, zero órfãs/isoladas/duplicadas; DOT regenerado com agrupamento configurado por domínio.
`verify` passou formatação, lint, tipos e arquitetura; Knip mantém somente os6 exports/9 tipos
Consumer/retenção preexistentes, então não declarar verificação integral verde. Revisão dedicada
§70 aprovada com ressalvas globais, sem bloqueio remanescente desta fatia. Docs donos e
ADR-0022 complementados sem novo contrato financeiro ou snapshot/migração destrutiva.

Nenhum perfil real, segredo, sessão, API externa, WhatsApp ou impressão física foi acessado/alterado
neste incremento. Piloto no aparelho ainda necessário: fechar versão antiga, abrir bundle atual,
retomar somente a conversa confirmada pela interface e enviar nova mensagem. Instalador anterior
não foi reconstruído. Dono: [Pedidos assistidos](../domains/pedidos-assistidos.md).

## Encerramento e retomada conjunta — 2026-10-12

Data: 2026-10-12.
Objetivo concluído: O-13Y, autorizado pelo proprietário após diagnóstico de pausa humana persistida.
Evidências: opção individual inicialmente desmarcada ao concluir/cancelar; CAS pedido/pausa, outro
pedido aberto (inclusive aprovado não concluído), envio/impressão e supressão protegidos. Pedido,
histórico, auditoria, pendentes reativas e retomada confirmam ou revertem juntos. Sem opção, conserva
a pausa. Aprovação/impressão recusam o comando. Entradas antigas continuam bloqueadas pelo marco;
preferências, confirmações de descadastro e resultados indeterminados permanecem preservados.

Validações: 84 arquivos/748 testes unitários e integração aprovados; build e 22 Electron E2E
aprovados, incluindo conclusão e cancelamento com retomada pela interface e reload. Formatação,
lint, tipos e arquitetura aprovados: 255 módulos/853 dependências, zero violações. `verify` para
somente nos 6 exports/9 tipos Knip preexistentes de Consumer/retenção, sem novos achados; suíte
executada separadamente. Grafo autoral: 127 entidades/269 relações, zero órfãs/isoladas/duplicadas;
DOT regenerado. Revisão dedicada §70 aprovada com ressalvas globais, sem bloqueio desta fatia.

Decisões abertas: piloto real e ressalvas globais de prontidão permanecem; nenhuma nova decisão
financeira ou credencial. Não houve acesso/alteração de perfil real, API externa, sessão, envio
WhatsApp ou impressão física nesta implementação; testes usam perfis temporários sintéticos.
Próximo objetivo menor: reabrir via `npm start`, encerrar/retomar um pedido de teste confirmado e
enviar nova mensagem após o marco. Pausas de pedidos anteriores já encerrados exigem retomada
individual em Conversas e retomada; atualização não as libera. Instalador não foi reconstruído.
Arquivos alterados: contratos de pedidos; controle SQLite/pedidos; handlers main/preload; confirmação
reutilizada no renderer; testes de contratos/IPC/SQLite/interface/Electron; donos, complemento
ADR-0020, registro, contexto, matriz, este checkpoint e grafos.

## MENU e continuidade após espera — 2026-10-13

Objetivo concluído: O-13Z, decisão explícita do proprietário registrada no ADR-0023. MENU retoma
o próprio contato em espera/humano/ferramenta/encerrado, conservando histórico, preferências e
confirmado/aprovado; somente rascunho é cancelado. Chegada local/seq antes da fila e geração
persistida invalidam ferramentas/saídas anteriores, sem misturar relógio remoto na expiração.
Uma ajuda aos cinco minutos e respostas reativas, sem lembretes periódicos. Assumir e aprovar/editar
pausam essa ajuda. Atendimento direto pelo celular não marca tomada humana no painel.

IA reusa providers/cofre/teto, com saída estruturada e contexto mínimo. Respostas financeiras,
cardápio e etapas não são substituídas. Restrição/consulta financeira numérica preservam proteção;
pedido de atendente tem prioridade sem bloquear permanentemente a ajuda autorizada. Quotas,
configuração, revisão, preferências, geração/chegada, sessão e validade possuem testes. Adapter
reconfere após resolver destinatário/carregar mídia; envio físico iniciado não pode ser revogado.

Validações: 85 arquivos/791 testes unitários e integração; build e 23 Electron E2E aprovados,
incluindo Assumir pela ponte real/reload. Lint, tipos e arquitetura aprovados: 262 módulos/916
dependências. `verify` para apenas nos 6 exports/9 tipos Knip preexistentes de Consumer/retenção,
sem novo achado; suíte completa executada separadamente.
Grafo autoral: 130 entidades/279 relações, zero órfãs/isoladas/duplicadas; DOT atualizado.
ADR contém oito critérios de alternativas. Revisão dedicada
aprovada sem bloqueio produtivo nesta fatia, com ressalvas de piloto e prontidão global.

Todos os dados/perfis de teste são sintéticos temporários. Nenhuma sessão/perfil real, segredo,
Consumer real, envio WhatsApp/API de geração ou impressão física foi usado/modificado. Não há
prova de paridade integral nem instalador reconstruído. Próximo ensaio: MENU em contato antigo;
pedido normal; esperar ajuda única; Assumir e verificar pausa. IA precisa estar habilitada com
chave/modelo válido e cota; falha/desabilitação usa orientação determinística, não chat livre.
Fontes financeiras e campanhas continuam nos gates e pendências anteriores.

## Retomada de rascunho interrompido — 2026-10-13

Objetivo concluído: O-13AA, autorizado pelo proprietário no ADR-0024. OI/OLÁ e expiração não
cancelam rascunho; resposta reativa oferece Continuar/Recomeçar/Atendente. Escolha separada da
etapa, persistida por loja/contato/pedido/revisão, sobrevive reinício e não aplica seu número a
campo/confirmar. Continuar conserva escolhas e registra atividade em nova revisão. Recomeçar
reusa cancelamento explícito/menu; pedido confirmado permanece intacto. Fonte/publicação alterada
exige pessoa. Endereço Consumer na confirmação não é republicado antes da reconferência existente.

Matriz de 57 casos novos: 14 etapas, saudação/expiração, reinício, dados/observações preservados,
separação da confirmação, escolha inválida, CAS, intervenção humana, isolamento, restrição/overflow,
rollback inicial/recomeço, retenção e bloqueio de ferramentas/cota direta. Sem lembrete novo de
abandono; espera humana de cinco minutos continua separada. Rascunho conserva prazo de 30 dias.

Validações: 86 arquivos/848 testes unitários e integração aprovados; build e 23 Electron E2E
aprovados. Formatação, lint, tipos e arquitetura aprovados: 267 módulos/955 dependências. `verify`
para somente nos 6 exports/9 tipos Knip anteriores de Consumer/retenção, sem novo achado; suíte
completa executada separadamente. Grafo autoral: 133 entidades/289 relações, zero órfãs/isoladas/
duplicadas; DOT regenerado. Revisão dedicada de código sem bloqueio; ressalvas de piloto/paridade
global continuam. Não houve acesso a perfil, credenciais, Consumer, envio WhatsApp/API ou impressora
reais. Dados/perfis de ensaio são temporários sintéticos. Instalador não reconstruído.

Próximo ensaio: reabrir com npm start; iniciar pedido, parar na salada/confirmação, voltar com OI,
escolher Continuar e conferir etapa preservada; só depois confirmar explicitamente. Testar também
Recomeçar/Atendente e retorno após republicar cardápio. Documentos/grafo indicam limites e decisão,
não são prova de operação real no aparelho.

## Hortifruti simplificado sem IA — 2026-10-13

Objetivo concluído: O-13AB, autorizado pelo proprietário no ADR-0025. Opção 2/delivery → 2/hortifruti
mostra modelo de lista, pede entrega/retirada, endereço somente quando necessário e pagamento.
Forma válida com campos completos encaminha resumo à revisão humana, sem observação/CONFIRMAR extras.
Restaurante preserva roteiro; rascunhos antigos em confirmação não são reescritos ou finalizados.
Sem IA no setor e na espera; bloqueio também nas reservas SQLite, sem consumo de cota.

46 casos novos cobrem modalidade/número/texto, quatro pagamentos, incompletude, LISTA/observações,
restrições, retorno/reinício, endereço ausente/falho/vencido/alterado, rejeição de modalidade oculta,
dúvidas de preço na correção, reserva direta de IA, idempotência e rollback de outbox/histórico.
Endereço publicado antes do pagamento mantém sessão/validade. Comanda gerada após aprovação
conserva produtos em linhas separadas, modalidade e pagamento, sem campos de refeições.

Validações: 86 arquivos/894 testes unitários e integração aprovados; build e 23 Electron E2E
aprovados. Formatação, lint, tipos e arquitetura aprovados: 267 módulos/962 dependências. `verify`
para nos 6 exports/9 tipos Knip preexistentes de Consumer/retenção; suíte completa executada
separadamente. Grafo autoral: 136 entidades/299 relações, zero órfãs/isoladas/duplicadas; DOT
regenerado. Revisão dedicada encontrou e corrigiu três riscos de gates, sem bloqueio remanescente.

Dados/perfis sintéticos temporários. Não houve acesso a credenciais, Consumer, sessão/perfil real,
envio WhatsApp/API ou impressão física. Instalador não reconstruído. Próximo ensaio: npm start,
2/delivery → 2/hortifruti, lista, retirada e pagamento; depois entrega com endereço vigente ou
informado. Conferir resumo em Pedidos e cozinha, aprovar e imprimir manualmente. Não comprova
paridade integral do legado, operação no aparelho ou resultado no driver/papel.

## Pedido livre e menos perguntas — 2026-10-13

Objetivo concluído: O-13AC, autorizado pelo proprietário no ADR-0026 após reler o `asa.txt`
preenchido. Evidências locais: lista recusada por formato/unidade, solicitação anterior ao setor
não aproveitada, formato repetido e abandono na observação opcional. Conversas/PII reais não foram
copiadas para testes, documentos ou grafo; cenários equivalentes usam dados sintéticos.

Hortifruti aceita texto descritivo literal, sem inventar quantidades/unidades. Solicitação anterior
ao setor usa campo JSON opcional local, não vai à IA e sobrevive reinício/falha. Modalidade tem
prioridade sobre acréscimo de lista; duplicação parcial não remove produtos novos. Comandos,
números isolados e ruído não viram compra. Rascunho antigo retido por unidade pode seguir pela
modalidade/FINALIZAR, sem migração de registros ou confirmação ao voltar com OI/Continuar.

Restaurante aceita 1qt, pergunta só quantidade se QT já informado e conserva número literal de
"uma pessoa" somente no contexto QT. Salada vai à modalidade; pagamento ao resumo/CONFIRMAR,
sem perguntas opcionais obrigatórias de observação. MAIS antes da modalidade mantém vários pratos.
Observação livre como "bem passado"/"com pouco sal" permanece local no item e não escolhe modalidade
nem confirma. Mídia não interpretada preserva etapa. Etapas antigas continuam compatíveis.

Validações: 86 arquivos/991 testes unitários e integração aprovados; build e 23 Electron E2E
aprovados, incluindo edição/aprovação/prévia literal do hortifruti. São 97 casos a mais que o
checkpoint anterior, cobrindo entrada livre/ruído, retorno/reinício, deduplicação, fluxo curto,
observações, campos obrigatórios, endereço/sessão/origem e rollback. Formatação, lint, tipos e
arquitetura aprovados: 267 módulos/968 dependências. `verify` para nos 6 exports/9 tipos Knip
preexistentes de Consumer/retenção, sem novo achado; suíte completa executada separadamente.
Grafo autoral: 139 entidades/309 relações, zero órfãs/isoladas/duplicadas; DOT regenerado.
Revisão dedicada aprovada com ressalvas globais/piloto, sem bloqueio de código remanescente.
CI remoto não executado nem comprovado; esse checkpoint não afirma aceitação global do produto.

Somente `asa.txt` foi lido como evidência autorizada. Dados/perfis de ensaio são sintéticos
temporários: sem acesso a Consumer/perfil/credenciais operacionais, envio WhatsApp/API ou impressão
física. Instalador não reconstruído. Loja ainda confere produtos, quantidades, estoque/preço e
produção antes da aprovação e impressão manual; escolha de pagamento não comprova recebimento.

Próximo ensaio: reabrir com npm start, 2/delivery → 2/hortifruti, texto livre, retirada e pagamento;
depois entrega com endereço verificado ou informado. Conferir o original em Pedidos e cozinha,
aprovar e imprimir manualmente. Restaurante: prato, 1qt, guarnição, salada, observação opcional,
modalidade, pagamento e CONFIRMAR. Parar/retomar também conserva rascunho, sem confirmação implícita.
Esse checkpoint antecede a detecção de resposta direta da equipe do ADR-0028, descrita abaixo.

### 2026-10-15 — tradução limitada, pausa da equipe e linguagem natural

Objetivos concluídos: O-13AD/AE/AF, conforme ADRs 0027/0028 e solicitação de linguagem natural.
Roteiro mecânico mantido; IA limitada ao publicado e ao texto verificável. No hortifruti, original
canônico e apresentação são separados. Cláusulas, pontuação, quantidade/unidade e negação preservadas;
sem evidência de separação, lista corrida continua literal. Lista compreendida localmente pula
catálogo/IA/cota. Modelo/configuração/limites/falhas não bloqueiam o caminho literal.

Resposta direta da equipe pausa PN/LID atuais por dez minutos renováveis, com deduplicação,
geração mínima e persistência aditiva. Preservar pedido e retomada pendente, opt-out silencioso,
sem reprocessar entradas antigas ou enviar mensagem no vencimento. Preferência nova após TTL
funciona, sem liberar saída velha nem Assumir permanente. Barreira antes do SDK/fallback e drenagem
normal de eventos retidos cobrem concorrência; falha ainda tenta encerrar navegador e é propagada.

Mensagens financeiras/pedidos não expõem backend, IA ou revisão humana; equipe confere os detalhes
antes de confirmar valor/preparo. Data da informação, sinal do saldo, telefone e limite de 48h
permanecem. Não afirma recebimento/produção iniciados nem regrava textos personalizados da loja.

Validações: 91 arquivos/1104 testes unitários e integração aprovados; build e 23 Electron E2E
aprovados. Cobertura inclui falha de IA/catálogo/cota, lista corrida, rollback, mudança de configuração,
privacidade, abandono/retomada, pausa renovada/reinício, eco SDK antes/depois do ID, intervenção no
gate/preparo/fallback de mídia, preferência antes/depois de TTL e falha ao fechar/desconectar.
Formatação, lint, tipos e arquitetura aprovados: 280 módulos/1035 dependências. `verify` continua
parando nos mesmos 6 exports/9 tipos Knip preexistentes de Consumer/retenção; sem commit ou CI remoto.
Grafo autoral: 145 entidades/325 relações, zero referências ausentes, isoladas ou duplicadas; DOT regenerado.
Revisão dedicada do Códice: aprovada com ressalvas, sem bloqueador remanescente neste incremento.

Nenhum teste acessou credenciais/perfil real, Consumer real, WhatsApp real, API paga ou impressora
física. Encerramento abrupto antes do commit e envio já iniciado não são revogáveis/garantidos.
`fromMe` também identifica outras ferramentas externas; associação ambígua pode bloquear a sessão.
Não equivale a prontidão total/paridade completa do legado. Dependências/campanhas/reconciliação
permanecem fora desta fatia.

Próximo objetivo menor: reabrir com `npm start` e ensaiar nas duas contas próprias lista livre com/sem
IA, pedido de refeição por número/texto, edição humana, pausa/renovação/retorno e impressão manual.
Conferir textos personalizados salvos separadamente; Assumir permanente continua disponível.

### 2026-10-15 — impressora salva por loja

Objetivo concluído: O-13AG, autorizado pelo proprietário no ADR-0029. Perfil possui campo aditivo
nulo para modo diálogo; nome interno exato salvo permite envio direto após clique manual.
Configurações → Perfil da loja oferece buscar, selecionar, trocar ou remover. Não altera padrão
do Windows nem imprime por salvar/receber/aprovar pedido. Nome e preferências sobrevivem ao reinício
e à atualização do nome da loja; leitura antiga não regrava JSON.

Lista atual no main, só nomes mínimos, até 200 filas e cinco segundos. Validação ao salvar nome novo
e antes do print; indisponível continua salvo, sem escolher outra fila nem repetir. Após carregar/
enumerar, reconferir perfil/dispositivo, loja/aplicativo e publicação vigente ou pedido aprovado,
revisão e conclusão. Mesma trava, cópia única, papel, cleanup e limites entre cardápio/comanda.
Prévia continua HTML/formato, sem perfil interno adicional. Persistência/auditoria do perfil reutilizadas.

Validações: 91 arquivos/1137 testes, incluindo catálogo/IPC, compatibilidade antiga, persistência,
troca/limpeza, falha, timeout, iframe, revisão/conclusão e mudança durante preparo; build e 24 Electron
E2E, incluindo seleção/troca/remoção após reload sem imprimir. Formatação, lint, tipos e arquitetura
aprovados: 282 módulos/1045 dependências. `verify` ainda para somente no Knip preexistente (6 exports/
9 tipos de Consumer/retenção); sem commit ou CI remoto. Revisão dedicada: sem bloqueador remanescente.
Grafo autoral: 148 entidades/334 relações, zero ausentes/isoladas/duplicadas; DOT atualizado.
Dados reais, WhatsApp/API e impressora física não acessados.

Próximo objetivo menor: reabrir com `npm start`, buscar e salvar a fila térmica real, imprimir uma
comanda aprovada e conferir papel/corte. Desligada pode aceitar trabalho na fila; não promete detectar
energia nem papel. Impressora PDF pode exigir diálogo próprio. Conferir fila antes de repetir.
Limites e operação pertencem a Identidade da loja. Atendimento e pendências anteriores permanecem.

### 2026-10-15 — hierarquia visual operacional

Objetivo concluído: O-13AH. Clientes possuem cartões com fundos alternados, nomes sem truncamento
e seleção escrita/borda azul. Perfil separa identificação, contato/saldo, compras e conta-corrente.
Geração da consulta evita substituir perfil/destaque por resposta antiga de outra seleção.
Pedidos possuem cabeçalho e borda por situação, rótulo explícito e observações destacadas.
Concluído prevalece sobre aprovado; produtos possuem cabeçalho e linhas alternadas.
Tokens claros/escuros independem da marca; contraste das paletas verde/azul também corrigido.
Sem alteração de contratos, significado financeiro, atendimento ou documento térmico de 80 mm.

Evidências: 91 arquivos/1144 testes unitários e integração aprovados; build, formatação, lint,
tipos e arquitetura aprovados (282 módulos/1045 dependências). `verify` continua interrompido
somente pelos mesmos 6 exports/9 tipos preexistentes do Knip; testes executados separadamente.
31 testes Electron E2E aprovados, incluindo seis combinações de tema/paleta sem violação séria
ou crítica de acessibilidade, seleção por teclado e cenário estreito a 200% em escuro/azul.
Capturas sintéticas claras/escuras de clientes/pedidos inspecionadas, sem dados de clientes reais.
Grafo autoral: 150 entidades/339 relações, zero ausentes/isoladas/duplicadas; DOT regenerado.
Revisão dedicada do Códice aprovada com ressalvas globais de Knip, CI remoto e piloto, sem bloqueador.
Sem commit, CI remoto, acesso a dados reais, WhatsApp/API ou impressora física.
Regras em Identidade da loja; não representa paridade completa com o legado.

## Checkpoint — 2026-10-16 — O-13AI

Objetivo concluído: consulta financeira própria com origem verificável de backup manual,
conforme [ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md).
Leitor limitado do cabeçalho nativo conserva a data de criação; nome/download/upload não renovam
o saldo. Autorização local já estava ativa. Novo backup preparado e importado com origem vigente
e contagens dos 12 grupos conferidas, preservando snapshots fechados e credenciais existentes.
Nenhuma mensagem enviada. Consulta é reativa, por telefone atual verificado e vínculo único.
Até dez compras e saldo importado; positivo identificado como aberto, zero/negativo preservados.

Validações: 92 arquivos/1161 testes aprovados; build, formatação, lint, tipos e arquitetura aprovados
(284 módulos/1051 dependências). `verify` para nos mesmos 6 exports/9 tipos Knip preexistentes de
Consumer/retenção, documentados nos checkpoints anteriores. Suíte executada separadamente.
Revisão dedicada aprovada; grafo com 153 entidades/346 relações, sem ausentes, duplicadas ou isoladas.
DOT regenerado. Sem commit, CI remoto ou novo ensaio Electron E2E nesta fatia.

Próximo objetivo menor: ensaiar SALDO/ÚLTIMAS 10 COMPRAS/DETALHES no aparelho próprio cadastrado e
conferir valores com o Consumer. Não liberar pausas humanas anteriores nem prometer saldo ao vivo.
Backups seguintes precisam de preparação/importação explícitas; monitor verifica só metadados.

Arquivos alterados: leitor e testes da origem Firebird, preparação local, rótulo do saldo positivo,
monitoramento/aviso, documentos proprietários, ADR, checkpoint e grafos.

## Complemento — 2026-10-16 — O-13AJ

Proprietário especificou resumo só com ticket/data e escolha de 1 a 10 para abrir a compra.
Implementado no complemento do ADR-0030. Valores e itens aparecem somente no detalhe solicitado.
Lista durável por conversa guarda a correspondência original; cada escolha revalida telefone atual,
cliente, snapshot, ordem, validade, sessão e geração. MENU/expiração/intervenção retiram contexto;
números fora da lista continuam no menu. Data ausente/inválida não é estimada; origem sem fuso usa
São Paulo. Comando anterior `DETALHES ticket` preservado, limitado às dez compras próprias.

Validações: 93 arquivos/1189 testes aprovados; build, lint, tipos, formatação e arquitetura aprovados
(287 módulos/1071 dependências). Testes incluem reinício, décima posição, snapshot/sessão distintos,
intervenção e rollback após inserir a lista, revertendo conversa/evento/outbox. Revisão dedicada
aprovada. Grafo com 154 entidades/350 relações e DOT regenerado. `verify` continua parando somente
nos mesmos 6 exports/9 tipos Knip preexistentes. Sem envio real, novo E2E, commit ou CI remoto.

Próximo objetivo menor: reabrir e ensaiar resumo → posição → detalhe → outra posição → MENU no
celular próprio, conferindo tickets, datas e valores com o Consumer. Pausas humanas preservadas.
Arquivos alterados: tipo/contrato da lista, resposta/roteamento financeiro, sidecar transacional,
gate de sessão, testes, documentos proprietários e grafo.

## Complemento — 2026-10-16 — O-13AK

Proprietário resolveu a ambiguidade: ignorar excluídos e preferir cadastro ativo mais recente.
Decisão no ADR-0031; seleção financeira usa DATAINSERT, sem inferir pelo código ou compras.
Data ausente/inválida/futura ou empate no maior instante mantém bloqueio. Fonte sem DATAINSERT
falha na validação do schema. Demais usos do telefone conservam seus critérios anteriores.
Complemento local do mesmo checksum preservou snapshot, origem e importação; consultas internas
de saldo e histórico passaram. Nenhuma mensagem enviada, conta mesclada ou telefone modificado.
Validações: 94 arquivos/1206 testes aprovados; build, formatação, lint, tipos e arquitetura
aprovados (289 módulos/1073 dependências). Revisão dedicada aprovada. Grafo com 158 entidades e
361 relações, sem referências ausentes; DOT regenerado e diff sem erros de whitespace.
`verify` ainda para nos mesmos 6 exports/9 tipos Knip preexistentes. Não houve novo E2E, envio real,
commit, instalador ou CI remoto. Ensaio no aparelho e reconciliação de valores permanecem pendentes.

Próximo objetivo menor: reabrir via `npm start`, consultar MENU → 4 → 2, selecionar compra e conferir
cadastro/ticket/data/itens; MENU → 4 → 1 para saldo. Dados continuam vindo do backup importado.
Arquivos alterados: seleção pura, contrato de cliente, extração/complemento/projeção de contatos,
testes de fronteira, texto do monitor, documentos proprietários, ADR, checkpoint e grafos.

## Complemento — 2026-10-16 — O-13AL

Relato do proprietário: cardápio sem pratos listados, com dez slots e apenas alguns publicados.
Causa reproduzida: dois fallbacks de tamanho retiravam a lista, inclusive após acrescentar a
orientação de pedido. Composição agora conta essa orientação e compacta para nomes ativos
numerados; título curto prioriza a lista. Se os nomes excederem a legenda, uma resposta de texto
preserva todos, sem segundo envio. Configuração salva, validade e confirmação humana preservadas.
Troca de prato em etapa de quantidade não foi alterada por esta correção de exibição.
Validações: 94 arquivos/1211 testes aprovados; 14 testes do domínio repetidos após simplificação
de defaults, também aprovados. Build, formatação, lint, tipos e arquitetura aprovados
(289 módulos/1073 dependências). Preservada a rejeição anterior de legenda incompatível em
gravação parcial com imagem mantida. Revisão dedicada aprovada. Grafo com 159 entidades/366
relações, sem referências ausentes, DOT regenerado e diff sem erros de whitespace.
Consulta local somente leitura confirmou todos os nomes ativos e orientação dentro da legenda,
com imagem e sem gravar configuração. `verify` segue bloqueado pelos mesmos achados Knip
preexistentes. Sem envio real, novo E2E, instalador, commit ou CI remoto.

Próximo objetivo menor: reabrir via `npm start`, enviar MENU → 1 e conferir nomes/números ativos;
escolher uma opção e conferir o prato anotado. Roteiro real pendente após reabrir.
Arquivos alterados: composição/descrição de cardápio, enfileiramento, regressões de domínio e
SQLite/outbox, orientação no editor, documentos proprietários, checkpoint e grafo.

## Complemento — 2026-10-17 — O-13AM

Proprietário autorizou imprimir manualmente pedidos abandonados sem exigir dados faltantes nem
confirmação final do cliente. ADR-0032: liberação da equipe em rascunho com conteúdo, metadado
opcional de origem humana, auditoria e pausa atômicas. Edição retira liberação; faltantes são
preservados. Prévia/impressão mantêm revisão/contexto e conferência, sem impressão automática.
Escolhas agrupadas aproveitam modalidade/pagamento antecipados, inclusive pelo parser local.
IA pode propor até oito campos literais; negação/incerteza também dentro da evidência é recusada.
Hortifruti preserva roteiro próprio. Nenhuma configuração real de IA ou pedido foi alterada.
Validações: 94 arquivos/1239 testes aprovados na suíte completa; 87 testes direcionados também
aprovados, incluindo caminho IPC de prévia/impressão de incompleto liberado, negação/incerteza
com evidência longa e pontuação. Build, formatação, lint, tipos e arquitetura aprovados
(289 módulos/1073 dependências). Revisão dedicada aprovada; grafo com 162 entidades/376 relações,
sem referências ausentes e DOT regenerado. `verify` para somente nos mesmos 6 exports/9 tipos
Knip preexistentes. Sem envio real, impressão física, novo E2E, instalador, commit ou CI remoto.

Próximo objetivo menor: reabrir via `npm start`, publicar oferta de hoje, iniciar pedido e parar
antes de modalidade/pagamento. Conferir pendências em Pedidos e cozinha, liberar manualmente,
visualizar e imprimir após conferência da via/fila. Ensaiar texto agrupado com e sem IA disponível.
Arquivos alterados: domínio e contrato de pedido, aprovação/edição SQLite, resumo/comanda, painel,
parser e schema/prompt/contexto IA, testes, ADR, documentos proprietários e grafos.

## Complemento — 2026-10-17 — O-13AN

Proprietário esclareceu delivery/retirada de QT tamanho único e pagamento distinguido por dinheiro
para troco. ADR-0033 registra política por publicação, capturada nos novos pedidos. Prato já marca
QT e pede somente quantidade; reservas/EX/RF/consumo local encaminham a pessoa. Dinheiro pergunta
troco; demais pagamentos aceitam maquininha/cartão/PIX. Declaração fica local, persiste no reinício
e aparece no resumo/comanda sem cálculo. Histórico e hortifruti conservam roteiro anterior.
Impressão manual de incompleto permanece disponível com pendências; nenhum envio/impressão real.

Validações: 95 arquivos/1272 testes aprovados na suíte completa. Mais 71 testes direcionados
aprovados após reforçar spy de provedor: roteiro QT, inclusive declaração de troco após reinício,
não chama IA mesmo habilitada com provedor indisponível. Revisão dedicada aprovou correções de
"quero local" e rótulo "cartão ou PIX". Build, formatação, lint, tipos e arquitetura aprovados
(291 módulos/1085 dependências); grafo com 165 entidades/384 relações, sem referências ausentes,
e DOT regenerado. `verify` para nos mesmos 6 exports/9 tipos Knip preexistentes; testes completos
foram executados separadamente. Sem instalador, commit ou CI remoto.

Próximo objetivo menor: reabrir via `npm start`, publicar oferta de hoje e usar MENU para novo
pedido. Conferir quantidade, entrega/retirada, dinheiro com/sem troco, cartão/PIX e liberação
manual de pendências; conferir via/fila e papel. Não converter rascunhos antigos.
Arquivos alterados: domínio, publicação/editor, contratos/contexto/prompt IA, aplicação,
continuidade, comanda e editor humano, testes, ADR, documentos proprietários e grafos.

## Complemento — 2026-10-20 — O-13AP

Proprietário autorizou recebimento automático ao chegar à prévia, continuação no mesmo envio e
aviso único ao imprimir a primeira comanda. Solicitações literais ficam destacadas e separadas
após reserva da impressão. Chegada ainda não processada bloqueia impressão; falha/reinício não
reenvia nem reimprime. Rascunho não promove produção; edição humana retira recebimento automático.
Pratos/clientes usam cartões e modal; ativos/celulares válidos têm prioridade visual sem mudar
ordem publicada ou identidade financeira. Alerta nativo genérico não expõe dados pessoais.

Evidências: suíte completa com 99 arquivos/1301 testes aprovada, incluindo regressões de
edição/rascunho e recuperação da fila do aviso. Oito testes de interface repetidos após corrigir
fechamento/foco do diálogo, também aprovados. Treze E2E Electron e um smoke direcionado aprovados:
ordenação, edição/persistência, acessibilidade, contraste, zoom 200% e retorno do foco ao cartão.
Build, formatação, lint, tipos e arquitetura aprovados (305 módulos/1152 dependências); revisão
dedicada aprovada. `verify` para nos mesmos 6 exports/9 tipos Knip preexistentes; suíte executada
separadamente. DOT regenerado e diff sem erro de whitespace.
Sem envio real, impressão física, instalador, commit ou CI remoto.

Próximo objetivo menor: ensaio de pedido no celular e impressão manual, com acréscimo antes e
depois do corte, aviso único e alerta Windows; conferir cartões com dados da loja.
Arquivos alterados: domínio/aplicação, persistência/outbox/impressão, main, interface, testes,
ADR-0036, documentos proprietários, contexto/registro/checkpoint/matriz/índice e grafos.

## Complemento — 2026-10-22 — O-13AQ e O-13AR

O-13AQ implementa o ADR-0037: cozinha somente após montagem, Rascunhos separados, impressão em
destaque e ações secundárias recolhidas. Histórico persiste sem linha do tempo visível. MAIS monta
outra combinação preservando os dados e itens anteriores, sem depender de IA; comanda distingue
seis combinações no ensaio automatizado. Consulta de grupos filtra antes do cursor/limite SQL.

O-13AR implementa o ADR-0038: dúvida explícita usa fatos públicos existentes, conserva escolhas e
retoma pergunta da etapa. Interpretação pode corrigir erro próximo de opção única e preencher campos
com evidência; quantidade e modalidade ausentes são perguntadas. Endereço verificado fica fora do
modelo. Troco numérico/incerto permanece local. Hortifruti mostra uma versão validada ou o original,
sem repetir solicitação inicial. Perfil público participa da invalidação de respostas pendentes.

Evidências: suíte completa aprovada com 99 arquivos/1332 testes, incluindo 179 direcionados de
interpretação, minimização, SQLite, perguntas, falhas e preservação do original. Build e oito E2E
Electron aprovados: cozinha compacta e configuração/gestão de pedidos pela ponte real. Formatação,
lint, tipos e arquitetura aprovados (310 módulos/1179 dependências). `verify` para nos mesmos seis
exports/nove tipos Knip preexistentes; testes executados separadamente. DOT regenerado; grafo
autoral com 175 entidades/412 relações, sem órfãs ou referências inválidas. Diff sem erro de whitespace.
Revisão dedicada aprovou código e fronteiras; quatro achados foram corrigidos e reproduções fechadas.
Sem envio real, impressão física, chamada ao provedor real neste incremento, instalador ou commit.
Consumo reservado localmente não comprova sucesso/custo do provedor externo.

Próximo objetivo menor: piloto no aplicativo reaberto, com cardápio de hoje e IA configurada;
conferir exemplo do nhoque, quantidade ausente, entrega/retirada, pergunta de horário no meio do
pedido e comanda única do hortifruti. Conferir várias combinações, rascunho impresso e papel real.
Não converter pedidos antigos nem retirar pausas já existentes.

Arquivos alterados: contratos, domínio/aplicação, persistência/continuidade, prompt estruturado,
comanda, main, interface/cozinha/configuração IA, testes, ADRs, donos/checkpoints/índice e grafos.

## Complemento — 2026-10-22 — O-13AS

Implementado ADR-0039: pedido reconhecido inicia por texto livre; pergunta natural de cardápio com
saudação envia a publicação e preserva rascunho/pedido recebido. Quantidade anterior ao prato é
durável e consumida na seleção. Recusa de vinagrete registra observação sem escolher Sem Salada
ou interromper a automação. Reconhecimento curto acompanha a próxima pergunta. Mensagem compreendida
localmente continua mesmo com IA indisponível, inválida ou recusando interpretação.

Endereço e pagamento fora da etapa são processados localmente. Rua parcial pede número/bairro,
mantém o pedido e não entra na IA. Logradouro multilinha e s/n também são omitidos da continuidade.
Endereço completo informado pelo cliente remove somente a origem cadastrada daquele pedido.
Novos QT capturam pagamento opcional na retirada; entrega e histórico conservam exigências.
Comanda distingue pagamento a combinar na loja, sem marcar valor recebido.

Regressões cobrem conversa de peixe em mensagens únicas/fragmentadas, reinício, pedido inteiro de quentinha,
IA simulada válida/indisponível/inválida/recusa, pedido sem menu, cardápio após recebimento, impressão,
política anterior, pagamento de entrega, endereço fora da IA e origem verificada. Suíte completa:
100 arquivos/1356 testes aprovados; oito E2E Electron, build, formatação, lint, tipos e arquitetura
aprovados (315 módulos/1194 dependências). `verify` para nos mesmos seis exports/nove tipos e oito
hints Knip preexistentes; testes foram executados separadamente. Grafo DOT regenerado; grafo autoral
com 176 entidades/417 relações, sem órfãs ou referências inválidas. Diff sem erro de whitespace.
Revisão dedicada aprovou o código; parcial aparece prioritariamente em cozinha/comanda/editor,
sem mostrar endereço antigo em substituição. Piloto real do provedor, WhatsApp e papel
continua pendente; nenhum envio, impressão física, credencial, Consumer ou conversa real foi alterado.

Próximo objetivo menor: reabrir compilação e iniciar novo teste com MENU; conferir quantidade antes
do prato, “sem vinagrete”, endereço/PIX juntos ou em partes e retirada sem pagamento. Conversas
humanas existentes não são retomadas nem reprocessadas automaticamente.
Arquivos alterados: domínio/contratos, abertura/condução/resposta, contexto/prompt IA, endereço,
prévia/comanda, renderer de cozinha, testes, ADR/donos/checkpoints/índice e grafos.

## Checkpoint O-13AT — perfis comportamentais e campanhas manuais

Data: 2026-10-23.
Objetivo concluído: perfil com comportamento e caderno local; campanha promocional manual com
seleção real, texto/imagem, prévia, teste, confirmação e fila durável separada (ADR-0040).

Evidências: histórico completo disponível no snapshot alimenta quantidade, valores conhecidos,
ticket médio, recência, intervalos, produtos/categorias e dias/horários. A consulta curta conserva
as dez compras. Caderno sugere texto para revisão sem envio autônomo. Divulgação segue revisão de
05/10 do ADR-0008; recusas e identidade recente única prevalecem. PN/LID, entrada pendente e LID
sem identidade protegem o envio; recusa prioritária sobrevive à saturação e à mensagem posterior.
Pausa/cancelamento, teste expirado, origem/sessão alteradas, revisão, resultado incerto e falha de
disco após aceite têm tratamento persistido. Auditoria mínima e conteúdo seguem 365/180 dias.

Validações: suíte completa com 107 arquivos/1403 testes aprovada. Após ajustes finais, 57 testes
focados de campanha, contrato, segurança, UI e saturação aprovados. Build/tipos aprovados; 33 E2E
anteriores passaram e o novo E2E de perfil/preparação passou após corrigir a contagem da fixture.
Preload inclui Zod já instalado no bundle, sem require externo e sem alterar sandbox/isolation.
Formatação, lint, tipos e arquitetura passaram no verify; ele para nos mesmos seis exports/nove
tipos e oito hints Knip preexistentes. Grafo DOT regenerado: 349 módulos/1314 dependências;
grafo autoral com 177 entidades/423 relações, sem duplicatas, órfãs ou referências inválidas.
Diff sem erro de whitespace. Revisão dedicada aprovada com ressalva somente do baseline Knip.
Cancelamento durante reserva com falha anterior à rede termina como cancelado no relatório;
regressão adicional aprovada e ressalva de classificação encerrada pelo revisor.

Decisões abertas: nenhuma para este incremento. Piloto de campanha comercial e retenção autônoma
continuam pendentes; nenhum envio real, impressão, acesso ao Consumer de produção ou mudança no
legado foi feito. O teste deve ser recebido e conferido pelo operador antes da confirmação do lote.

Próximo objetivo menor: reabrir o aplicativo, revisar público e texto, enviar um teste autorizado
no próprio celular e só então confirmar a campanha concreta. Fonte alterada ou prazo de uma hora
vencido exige nova prévia/teste; consulte o relatório para não selecionar novamente aceitos ou
indeterminados. Retenção autônoma permanece em fluxo separado, sem agendamento habilitado.
Arquivos alterados: contratos/ports, domínio de perfil/campanha, aplicação de preparação/gerência/
execução, repositório SQLite, gates/recusas/alias do atendimento, integração Consumer e WhatsApp,
preload/build, UI, testes sintéticos/E2E, donos, ADR, registros/checkpoints e grafos.

## Gatilhos de parada

Ensaio financeiro de 2026-10-16: origem vigente, mas telefone atual em dois cadastros ativos.
Bloqueio correto de identidade; mensagem corrigida para conferência do cadastro. 49 testes
direcionados e lint aprovados; revisão dedicada aprovada. Definição humana recebida depois e
implementada no O-13AK/ADR-0031 acima. Não escolher por nome, mesclar contas ou retirar os gates.
Nenhuma alteração no Consumer nem divulgação financeira real.

Parar e registrar `aguardando proprietário` em vez de inventar uma resposta quando houver:

- mudança de política financeira ou de envio;
- escolha entre uma loja e várias lojas por instalação;
- acesso ao Firebird de produção;
- alteração do adapter de WhatsApp ou da contingência aceita;
- armazenamento, exportação ou rotação de credenciais;
- perda, migração destrutiva ou retenção de dados;
- licenciamento, ativação, cobrança do produto ou funcionamento offline;
- breaking change em contrato público.

## Formato do próximo checkpoint

Ao terminar um objetivo menor, atualize somente estes campos:

```text
Data:
Objetivo concluído:
Evidências:
Validações:
Decisões abertas:
Próximo objetivo menor:
Arquivos alterados:
```

Não registre segredos, dados reais, sessões WhatsApp, backups ou conteúdo de clientes neste plano.
