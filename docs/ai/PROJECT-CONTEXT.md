# Contexto do Projeto — Painel vHUB

> Entrada rápida para qualquer IA, agente ou novo mantenedor.
> Atualizado em 2026-12-11. Não substitui o Códice, os ADRs nem os documentos proprietários.

Prioridade de engenharia solicitada pelo proprietário: fortalecer o motor antes de ampliar a
integração Consumer. Sequência e critérios em [`apiconsumer.md`](../../apiconsumer.md#0-fundação-v2-antes-da-ampliação-das-integrações);
checkpoints da fundação em [`EXECUTION-PLAN.md`](EXECUTION-PLAN.md). Os pilotos comerciais continuam
sujeitos às validações já registradas; a fundação não comprova homologação operacional.

O [ADR-0041](../decisions/0041-credencial-padrao-em-backup-isolado.md) autoriza a tentativa
automática da credencial pública padrão apenas na restauração temporária do backup Consumer.
Credenciais personalizadas salvas no cofre têm prioridade. Um ensaio no executável empacotado,
com perfil isolado e somente o link da pasta, importou 376 clientes e 621 produtos; a autorização
financeira ficou desligada nesse ensaio.

A fundação atual acrescenta ciclo SQLite com drenagem e recuperação compartilhada, referência
sintética de carga, seletor de fontes por consulta e contratos separados para as quatro operações
do parceiro Consumer. A revisão de prioridade sob saturação está em andamento. A seleção ainda usa
fakes; publicação durável e composição HTTP passaram por simulador sintético. O painel emite token
isolado por loja e inicia, sob comando, uma API de teste restrita ao loopback do mesmo computador.
O vínculo com o pedido assistido e a homologação operacional permanecem pendentes.
Evidência do protocolo e limitações estão em `apiconsumer.md`.

## 1. Estado em uma frase

O [ADR-0042](../decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md) acrescenta
combinações por quentinha, orientação contextual, recuperação de mal-entendidos, novo pedido
separado do recebido e abas Cozinha/Conferência/Rascunhos/Histórico. Impressão automática depende
de configuração explícita por loja e elegibilidade; implantação anterior continua manual.
Piloto real de conversa e papel permanece necessário. A prioridade de arquitetura segue sendo
motor independente dos adapters, com contingência por capacidade e um responsável por efeito;
integrações oficiais adicionais permanecem no plano, sem troca automática de canal.

O [ADR-0040](../decisions/0040-perfis-comportamentais-e-campanhas-manuais.md) implementa perfil
comportamental local sobre o histórico disponível e caderno de lembretes para revisão. Campanhas
promocionais têm seleção, texto/imagem, teste, confirmação e fila SQLite separada com pausa,
cancelamento, recuperação, preferências PN/LID e relatório. Não dependem da IA. Piloto comercial
real e retenção autônoma continuam pendentes; nenhuma campanha foi enviada nesta tarefa.

O [ADR-0039](../decisions/0039-pedido-natural-incremental-e-pagamento-na-retirada.md) corrige entrada
natural e acumulação: quantidade antes do prato, recusa de acompanhamento como observação,
endereço/PIX locais fora da ordem e pergunta somente do que falta. Novos QT permitem retirada
sem perguntar pagamento. IA opcional e roteiro local compartilham validação; piloto real permanece pendente.

O [ADR-0038](../decisions/0038-ia-em-duvidas-e-pedidos-sem-duplicacao.md) amplia interpretação de
pedidos difíceis e dúvidas sobre informações públicas da loja, preservando roteiro local,
campos ausentes e vínculo de endereço fora da IA. Hortifruti imprime uma única versão validada
ou o original. Perfil público participa da revalidação; ensaio real do novo fluxo permanece pendente.

O [ADR-0037](../decisions/0037-cozinha-apos-montagem-e-varias-quentinhas.md) separa a fila Para cozinha
dos rascunhos em montagem, reduz ações visíveis e retira a linha do tempo da interface preservando
histórico. MAIS permite montar várias quentinhas distintas na mesma comanda, inclusive no pagamento,
com escolhas anteriores preservadas e fluxo local sem IA.

O [ADR-0036](../decisions/0036-previa-recebida-producao-e-operacao-compacta.md) atualiza o fluxo do
restaurante: montagem completa recebe a prévia e a continuação sem confirmação adicional; impressão
manual da comanda aciona um único aviso de produção. Solicitações antes/depois do corte são preservadas
e restrições exigem atendente. Pratos/clientes usam cartões e janelas; novos pedidos têm alerta do Windows.

O Painel vHUB está em **implementação incremental**: Discovery, arquitetura e decisões D-01 a D-10
foram concluídos. Domínio puro, contratos e fakes estão autorizados; integrações reais exigem os
testes e gates definidos nos documentos proprietários.

Entregável ativo: [piloto com duas contas próprias](../operations/piloto-whatsapp-dois-celulares.md)
no aplicativo. O proprietário confirmou entrada automática e cardápio com imagem/legenda.
O [ADR-0033](../decisions/0033-quentinha-delivery-e-troco.md) simplifica novos pedidos do restaurante
para QT de tamanho único, entrega/retirada e dinheiro/troco ou maquininha. Política por publicação,
histórico preservado e declaração de troco local; piloto no celular e papel pendente.
O [ADR-0034](../decisions/0034-atualizacao-automatica-consumer-e-rascunho.md) autoriza reutilizar a
pasta Drive e a credencial Firebird protegida já salvas para tentar atualizar o backup na abertura,
sem acessar o Firebird de produção. Falha conserva a projeção fechada. Endereço usa o mesmo telefone
verificado e cadastro ativo mais recente; rascunho com conteúdo pode ser impresso manualmente, marcado
como tal, sem enviar, aprovar ou retomar bot.
O [ADR-0035](../decisions/0035-continuacao-configuravel-apos-confirmacao.md) permite uma continuação
diária opcional no mesmo retorno reativo a CONFIRMAR, para oferta ou recado controlado pela loja. Não
cria item, preço, disponibilidade, impressão, preparo, campanha ou envio posterior; a revisão humana permanece.
O [ADR-0032](../decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md) autoriza a equipe
a liberar rascunhos com conteúdo para impressão manual, mesmo com dados pendentes ou sem confirmação
final do cliente. Liberação auditada pausa o bot; edição invalida autorização. Comanda distingue
origem humana e ausências. Escolhas agrupadas incluem modalidade/pagamento com validação literal,
regras locais e IA opcional; não há ativação automática de IA, envio ou impressão neste incremento.
Consulta financeira própria, publicação diária e monitor de backup estão implementados para o
próximo ensaio. Retomada individual auditada e complementação de telefones Consumer estão
implementadas; a complementação foi validada localmente sem regravar a base fechada. Reconciliação
financeira contra o legado, piloto de campanhas e substituição integral ainda não estão concluídos.
Consulta própria por WhatsApp foi reiterada pelo proprietário no
[ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md), incluindo origem nativa
de backup manual. Novo backup foi importado localmente com origem vigente; o piloto de consulta
no aparelho e a reconciliação de valores continuam pendentes. Não há escuta do Firebird de produção.
O mesmo ADR inclui resumo numerado só com ticket/data e escolha de 1 a 10 para detalhar a própria
compra, preservando correspondência durável, identidade, sessão, origem e navegação normal fora da lista.
O ensaio posterior encontrou duplicidade ativa com origem vigente. O proprietário definiu ignorar
excluídos e usar o DATAINSERT mais recente comprovado e único, conforme
[ADR-0031](../decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md). Data ausente/inválida ou
empate mantém bloqueio. Complemento local idempotente preservou snapshot/origem/importação;
consultas internas de saldo e histórico passaram sem enviar mensagens. Ensaio no celular pendente.
Montagem contextual de refeições, IA opcional limitada e comanda manual após revisão humana estão
implementadas para piloto no [ADR-0019](../decisions/0019-pedidos-contextuais-ia-e-comanda.md).
Cardápio corrigido em 2026-10-16: nomes/números ativos não desaparecem ao exceder a legenda da
imagem; compactação e resposta única em texto no caso extremo estão no dono de Pedidos assistidos.
Identificação administrativa, edição humana com nova revisão, conclusão e histórico de pedidos
estão no [ADR-0020](../decisions/0020-identificacao-e-gestao-humana-pedidos.md), sem integrar Firebase.
Seu complemento de 2026-10-12 permite encerrar e retomar o bot individualmente na confirmação
de conclusão/cancelamento; reconexão/atualização não liberam pausas anteriores.
O [ADR-0023](../decisions/0023-reinicio-menu-e-continuidade-ia.md) permite MENU explícito do cliente
nessas pausas, mantendo pedidos confirmados/histórico. Uma ajuda após cinco minutos e respostas
às novas entradas usam IA estruturada/configurada ou orientação local. Assumir, aprovar/editar
pausam a ajuda; resposta direta no celular passa pela janela do ADR-0028, sem Assumir permanente.
O [ADR-0024](../decisions/0024-retomada-segura-rascunho-abandonado.md) protege abandono nas etapas:
saudação/expiração oferecem Continuar/Recomeçar/Atendente, sem cancelar nem confirmar implicitamente.
Escolha durável e publicação são reconferidas; não há novo disparo de abandono.
O [ADR-0025](../decisions/0025-hortifruti-simplificado-sem-ia.md) simplifica hortifruti sem IA:
lista, modalidade, endereço necessário e pagamento encaminham resumo, mantendo aprovação da loja
antes da impressão manual. Restaurante conserva seu roteiro e confirmação.
O [ADR-0026](../decisions/0026-pedido-livre-hortifruti-e-menos-perguntas.md) aceita pedido livre literal
no hortifruti, preserva solicitação anterior ao setor e encurta perguntas opcionais de refeições.
Não inferir quantidade/unidade: a loja confere os dados; restaurante conserva CONFIRMAR explícito.
O [ADR-0027](../decisions/0027-ia-tradutora-de-pedidos.md) admite organização literal opcional do
hortifruti por IA limitada, sem inventar fatos e mantendo caminho automático sem IA. O
[ADR-0028](../decisions/0028-pausa-por-mensagem-do-atendente.md) pausa dez minutos por resposta direta
da equipe, renovável e persistida por contato, sem replay. Linguagem ao cliente foi naturalizada,
sem expor detalhes internos nem prometer produção/entrega ou pagamento já confirmados.
Após impressão anterior aprovada pelo proprietário, comanda compacta/prévia, endereço cadastrado
e escolha de pagamento estão no [ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md).
Escolhas agrupadas validadas, alternativas individuais e pedidos de hortifruti separados estão no
[ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md); disponibilidade exige pessoa.
Complemento de navegação por número/texto e mensagens WhatsApp espaçadas está em
[Pedidos assistidos](../domains/pedidos-assistidos.md), sem liberar conversas suspensas automaticamente.
Perfil persistido com logo/contatos, configurações por assunto, slots diários e impressão manual
do cardápio estão no [ADR-0018](../decisions/0018-identidade-loja-e-cardapio-estruturado.md).
Impressora opcional salva/trocável por loja e eliminação da seleção repetida, mantendo clique manual,
estão no [ADR-0029](../decisions/0029-impressora-salva-por-loja.md).

Checkpoint operacional: [`EXECUTION-PLAN.md`](EXECUTION-PLAN.md).
Decisões registradas: [`DECISION-REGISTER.md`](DECISION-REGISTER.md).
Ficha consolidada: [`OWNER-DECISION-SHEET.md`](OWNER-DECISION-SHEET.md).
Matriz de prontidão: [`READINESS-MATRIX.md`](READINESS-MATRIX.md).

## 2. Leitura obrigatória

Leia nesta ordem antes de agir:

1. [`AGENTS.md`](../../AGENTS.md) — regras curtas para qualquer agente;
2. [`CLAUDE.md`](../../CLAUDE.md) — protocolo operacional completo;
3. [`arc.md`](../../arc.md) — Códice Arquitetural e autoridade máxima;
4. este arquivo — identidade, estado e roteamento de contexto;
5. [`00-DISCOVERY-REPORT.md`](../00-DISCOVERY-REPORT.md) — evidência do legado;
6. o documento e os ADRs proprietários da tarefa em andamento.

Em conflito: **Códice → ADR aceito → documento proprietário → implementação e testes**.
Uma divergência entre documentação e comportamento real deve ser registrada e resolvida, não
escondida.

## 3. Identidade do produto

O Painel vHUB é um produto desktop Windows comercial da **vHUB** para empresas que usam o
Consumer como PDV principal. Ele evolui um bot de cobrança em produção para uma plataforma
modular de operação, relacionamento e atendimento pelo WhatsApp.

Modelo de identidade a preservar:

| Camada                         | Dono ou origem                         |
| ------------------------------ | -------------------------------------- |
| Produto, distribuição e código | vHUB                                   |
| Publisher, assinatura e update | vHUB                                   |
| Instalação licenciada          | empresa cliente                        |
| Identidade operacional         | loja configurada naquela instalação    |
| Dados e credenciais            | empresa cliente, sob regras do produto |

**Vale Verde é exemplo real do legado, não a marca do produto.** Nome da loja, logotipo,
cores, imagens, textos e preferências operacionais devem ser configuração, nunca fork de código.
O limite entre presença obrigatória da marca vHUB e personalização da loja ainda exige decisão
comercial. O proprietário confirmou o ícone Void em `build/`; detalhes do ativo estão no ADR-0012.

## 4. Resultado de produto esperado

O alvo precisa preservar o que funciona no sistema de produção e acrescentar, de forma modular:

- cobrança com regras financeiras explícitas e testadas;
- campanhas duráveis, pausáveis, retomáveis, idempotentes e auditáveis;
- consentimento, preferências e descadastro determinístico antes de qualquer envio;
- atendimento bidirecional pelo WhatsApp;
- respostas rápidas, como o cardápio do dia publicado pela própria loja;
- IA para compreender intenção, consultar ferramentas permitidas e escalar para uma pessoa;
- automações por padrões de compra, frequência, dia e horário, sujeitas a política de contato;
- importação integral e verificável dos backups do Consumer;
- configuração completa pelo front-end, sem editar código ou arquivo secreto manualmente;
- atualização remota assinada, recuperação, diagnóstico e suporte comercial.

Campanha e cobrança continuam sendo capacidades do produto. O problema a corrigir é o envio sem
preferência, sem supressão e sem atendimento de retorno — não a existência dessas capacidades.

## 5. O que existe e o que não existe

| Área         | Confirmado no legado                                         | Ausente ou insuficiente no legado                         |
| ------------ | ------------------------------------------------------------ | --------------------------------------------------------- |
| WhatsApp     | sessão, QR, conexão e envio                                  | entrada de mensagens, atendimento e opt-out               |
| Consumer     | backup local/Drive, restauração isolada e snapshot em SQLite | leitura ao vivo segura e contrato de sincronização        |
| Cobrança     | cálculo, PIX, templates, validação e relatórios              | modelo formal, migrations e auditoria completa            |
| Campanha     | seleção, teste obrigatório, pausa e cancelamento em memória  | durabilidade, retomada e idempotência                     |
| IA           | copilot interno com OpenAI/Gemini e contexto selecionado     | assistente de cliente, ferramentas limitadas e governança |
| Configuração | arquivos e telas parciais                                    | coesão, schema, migrations e armazenamento seguro         |
| Atualização  | infraestrutura declarada apenas no alvo                      | runtime, assinatura, canais, rollback e telemetria        |
| Marca        | identidade Vale Verde fixa em partes do legado               | tema e identidade por loja                                |

Não assumir que o legado já recebe mensagens, respeita consentimento, trabalha diretamente na
base Firebird de produção ou possui multiempresa simultânea. O Discovery provou o contrário.

## 6. Princípios inegociáveis

- O legado externo em `C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas` é **somente leitura**.
- A fotografia `botcobrança/` não faz parte do índice semântico do produto alvo.
- Nenhuma função do legado pode desaparecer sem decisão e teste de caracterização.
- Domínio não depende de Electron, WhatsApp, Firebird, IA, React, banco ou HTTP.
- Todo dado externo passa por validação runtime; todo IPC possui contrato explícito.
- Segredo nunca entra no Git, log, exportação de diagnóstico ou backup comum.
- Política financeira, de envio, segurança, credenciais e perda de dados exige decisão humana.
- IA sugere e executa somente ferramentas autorizadas; não decide consentimento nem descadastro.
- Uma regra possui um único dono documental. Este arquivo aponta, não copia a especificação.

## 7. Configuração pelo cliente

O painel deve permitir configurar, com validação e ajuda contextual:

- perfil da empresa e da loja;
- marca operacional: nome, logo, cores, imagens e textos;
- caminhos locais e do Google Drive para backups do Consumer;
- agenda de importação, retenção e recuperação;
- sessão e estado do WhatsApp;
- provedor, modelo, chave, limites e orçamento de IA;
- horário de atendimento, tom de voz, cardápio e respostas operacionais;
- regras de campanha, segmentos, frequência, consentimento e supressão;
- usuários, permissões, privacidade, exportação e exclusão de dados;
- canal de atualização permitido pela política comercial.

Segredos devem ser protegidos por `safeStorage` ou cofre equivalente. Seletores nativos devem
escolher caminhos. A interface pode substituir um segredo, mas nunca precisa devolver seu valor em
texto aberto. Backup de configuração, sessão do WhatsApp e credenciais são artefatos distintos.

## 8. IA e atendimento

A arquitetura de IA deve separar quatro responsabilidades:

1. detectar intenção e contexto mínimo necessário;
2. consultar ferramentas com schemas e permissões;
3. gerar uma resposta dentro da política da loja;
4. registrar evidência e escalar quando houver dúvida, risco ou pedido humano.

Fluxos críticos permanecem determinísticos: opt-out, consentimento, cobrança, cálculo financeiro,
identificação de cliente, autorização e supressão de campanha. Nenhum prompt substitui regra de
negócio. Dados pessoais e financeiros só entram no contexto quando o caso de uso, a finalidade e a
minimização estiverem documentados.

## 9. Decisões humanas registradas

D-01 a D-10 estão aceitas e ligadas aos respectivos ADRs. O atendimento personalizado está no
ADR-0015 e o complemento de validade/publicação diária no ADR-0016. Novas regras de negócio, mudanças financeiras, envio automático, perda de dados, breaking
changes ou armazenamento diferente de credenciais continuam acionando a parada do §98.

## 10. Fontes únicas de verdade

| Pergunta                                      | Consultar                                               |
| --------------------------------------------- | ------------------------------------------------------- |
| Qual é a lei do projeto?                      | `arc.md`                                                |
| Como um agente deve trabalhar?                | `CLAUDE.md`                                             |
| Qual é o estado e por onde começar?           | este arquivo                                            |
| O que o legado realmente faz?                 | `docs/00-DISCOVERY-REPORT.md`                           |
| Por que uma decisão foi tomada?               | `docs/decisions/`                                       |
| Como decisões, riscos e requisitos se ligam?  | `.knowledge/project-graph.jsonl`                        |
| Quais símbolos e referências existem?         | Serena                                                  |
| Qual é o grafo derivado e o risco de mudança? | RepoWise                                                |
| Qual é a API atual de uma biblioteca?         | documentação oficial via Context7                       |
| Qual é o contrato executável?                 | `src/contracts/` e testes, depois que forem autorizados |

Serena não mantém memória neste projeto. O Memory MCP guarda apenas intenção humana no grafo
versionado. RepoWise mantém fatos regeneráveis do código em `.repowise/`, que permanece ignorado.

## 11. Estado da engenharia

- `docs/00-DISCOVERY-REPORT.md`: concluído;
- `docs/01-TECHNOLOGY-DECISION.md`: concluído;
- arquitetura alvo, dados, integrações, IA, segurança, update e migração: documentados;
- ADRs 0001 a 0043: decisões registradas; donos descrevem atendimento, pedidos, impressão e consulta financeira própria com origem verificável;
- shell Electron, domínio de atendimento, contratos e recepção transacional: implementados e
  testados;
- preferência e opt-out por finalidade: implementados no domínio;
- conexão real assistida do WhatsApp e diagnóstico/download temporário Consumer: disponíveis para
  piloto; entrega e restauração de sessão aguardam observação nos celulares;
- cofre local Gemini/OpenAI e interpretação de pedidos: conectados por configuração explícita,
  limites persistidos e teste sintético; servidor IA local compatível também configurável, sem chave;
- catálogo Gemini sob demanda e diagnóstico sanitizado: implementados; um ensaio real de pedido
  sintético respondeu, sem validar todas as contas ou o ciclo completo no WhatsApp;
- Serena 1.7.0: health check semântico concluído;
- RepoWise 0.43.0: índice estrutural inicial gerado localmente, sem modelo e sem custo;
- Memory MCP: grafo versionado e portátil por caminho relativo;
- importação explícita de backup isolado e financeiro próprio: implementados; reconciliação real pendente;
- IA de pedidos inicia desligada; campanhas exigem teste/confirmação; Firebird de produção não habilitado.

Comandos essenciais:

```bash
npm ci
npm run verify
npm run test:e2e
npm run arch:graph
serena project health-check .
repowise status
```

Em clone novo, gere o índice derivável sem IA e sem sobrescrever arquivos de agente:

```powershell
uvx --from repowise==0.43.0 repowise init . --no-prose --no-editor-setup `
  --no-claude-md --no-agents --no-codex --no-onboarding -x botcobrança/ -y
```

No Windows com console legado, defina `PYTHONUTF8=1` antes do health check do Serena; isso evita
falha apenas na impressão do símbolo de sucesso.

O `npm run verify` deve passar antes de commit. Se falhar por trabalho preexistente no diretório,
separe a causa e não formate, apague ou reverta alterações de outra pessoa.

## 12. Próxima sequência

1. ensaiar financeiro próprio, validade de origem e publicação diária no piloto;
2. reconciliar os grupos Consumer contra backup real autorizado;
3. separar/republicar alternativas antigas, importar origem vigente e ensaiar pedidos dos dois setores no aparelho/papel;
4. configurar/testar BYOK e limites de IA no piloto, sem atribuir autoridade comercial ao modelo;
5. ensaiar reset/reconexão e restauração de sessão;
6. ensaiar campanha promocional com teste concreto, seleção conferida e acompanhamento dos resultados.

## 13. Manutenção deste arquivo

Atualize somente quando mudar a fase, o próximo entregável, a identidade do produto ou o mapa das
fontes de verdade. Detalhes pertencem ao documento proprietário e ao grafo; não os replique aqui.
Toda atualização deve conferir `CLAUDE.md`, `docs/README.md` e o nó de contexto no grafo para evitar
onboarding contraditório.
