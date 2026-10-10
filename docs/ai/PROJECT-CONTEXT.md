# Contexto do Projeto — Painel vHUB

> Entrada rápida para qualquer IA, agente ou novo mantenedor.
> Atualizado em 2026-10-10. Não substitui o Códice, os ADRs nem os documentos proprietários.

## 1. Estado em uma frase

O Painel vHUB está em **implementação incremental**: Discovery, arquitetura e decisões D-01 a D-10
foram concluídos. Domínio puro, contratos e fakes estão autorizados; integrações reais exigem os
testes e gates definidos nos documentos proprietários.

Entregável ativo: [piloto com duas contas próprias](../operations/piloto-whatsapp-dois-celulares.md)
no aplicativo. O proprietário confirmou entrada automática e cardápio com imagem/legenda.
Consulta financeira própria, publicação diária e monitor de backup estão implementados para o
próximo ensaio. Retomada individual auditada e complementação de telefones Consumer estão
implementadas; a complementação foi validada localmente sem regravar a base fechada. Reconciliação
financeira contra o legado, pedidos estruturados, IA, impressão, campanhas e
substituição integral do legado ainda não estão concluídos.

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
- ADRs 0001 a 0017: aceitos; retomada e telefones estão no ADR-0017;
- shell Electron, domínio de atendimento, contratos e recepção transacional: implementados e
  testados;
- preferência e opt-out por finalidade: implementados no domínio;
- conexão real assistida do WhatsApp e diagnóstico/download temporário Consumer: disponíveis para
  piloto; entrega e restauração de sessão aguardam observação nos celulares;
- cofre local e interface para chaves Gemini/OpenAI: implementados; teste de provedor e geração de
  resposta ainda não conectados;
- Serena 1.7.0: health check semântico concluído;
- RepoWise 0.43.0: índice estrutural inicial gerado localmente, sem modelo e sem custo;
- Memory MCP: grafo versionado e portátil por caminho relativo;
- importação explícita de backup isolado e financeiro próprio: implementados; reconciliação real pendente;
- IA, campanhas e acesso ao Firebird de produção: não habilitados.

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
3. implementar coleta de pedidos, revisão humana e resumo de produção/impressão;
4. implementar memória limitada e orçamento antes dos adapters Gemini/OpenAI;
5. ensaiar reset/reconexão e restauração de sessão;
6. implementar campanhas separadamente com seleção, teste, confirmação e recuperação durável.

## 13. Manutenção deste arquivo

Atualize somente quando mudar a fase, o próximo entregável, a identidade do produto ou o mapa das
fontes de verdade. Detalhes pertencem ao documento proprietário e ao grafo; não os replique aqui.
Toda atualização deve conferir `CLAUDE.md`, `docs/README.md` e o nó de contexto no grafo para evitar
onboarding contraditório.
