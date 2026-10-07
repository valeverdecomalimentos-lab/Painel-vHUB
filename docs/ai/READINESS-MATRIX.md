# Matriz de Prontidão — Painel vHUB

- **Data:** 2026-10-04
- **Dono:** `docs/ai/EXECUTION-PLAN.md`
- **Uso:** orientar retomada e impedir que um rascunho seja confundido com autorização de implementação

## Estado por objetivo

| Objetivo        | Artefato                         | Evidência atual                                                   | Bloqueio para aceitar                     |
| --------------- | -------------------------------- | ----------------------------------------------------------------- | ----------------------------------------- |
| O-00/O-01/O-01A | contexto, Discovery e tecnologia | documentos revisados e ferramentas verificadas                    | nenhum conhecido                          |
| O-02            | arquitetura alvo                 | D-01 a D-10 aceitas e ADR-0015 registrado                         | nenhum                                    |
| O-02A           | registro e ADRs                  | respostas do proprietário registradas em 2026-09-27               | nenhum                                    |
| O-03            | modelo de domínio                | regras de instalação, Consumer, retenção, cobrança e atendimento  | nenhum para implementação incremental     |
| O-04            | fronteiras de módulos            | donos, ports e direção de dependências                            | detalhar contrato por incremento          |
| O-05            | dados e migrations               | snapshots, retenção e backup possuem decisões aceitas             | schema e restauração por incremento       |
| O-06            | integrações                      | baseline aceita; validação real assistida em implementação        | testes do adapter e recuperação           |
| O-07            | IA e atendimento                 | menu, ferramentas, Gemini/OpenAI, fallback e handoff aceitos      | nenhum decisório                          |
| O-08            | MCP                              | configuração e health checks registrados                          | nenhum conhecido                          |
| O-09            | segurança                        | threat model, retenção e cofre possuem decisões aceitas           | runbooks antes de produção                |
| O-10            | update                           | manifesto HTTPS, assinatura, compatibilidade e rollback           | certificado e endpoint antes de publicar  |
| O-11            | migração                         | ondas, staging, cutover e rollback                                | ensaio antes de corte real                |
| O-12            | ADRs faltantes                   | D-01 a D-10 e ADR-0015 aceitos                                    | nenhum conhecido                          |
| O-13            | fundação de código               | kernel, IPC, shell, domínio, recepção e SQLite transacional       | IA, Consumer e adapters por fatia         |
| O-13J           | persistência e outbox            | schema v2, reserva, comprovante, retenção e recuperação           | piloto e observação operacional           |
| O-13K0          | validação operacional real       | QR e envio manual aprovados pelo operador em duas contas próprias | entrada automática, reset e restauração   |
| O-13N           | credenciais Gemini/OpenAI        | cofre do Windows e interface sem retorno da chave em claro        | teste dos providers e adapters reais      |
| O-13O           | sessão QR operacional            | QR sem identificador do renderer e contexto local por loja ativa  | pareamento e restauração observados       |
| O-13P           | campanhas                        | wizard do legado caracterizado; regras de migração registradas    | Consumer, preferências, outbox e executor |
| O-13L           | snapshot Consumer                | cópia Drive, hash, retenção, recuperação e restauração isolada    | 12 grupos, reconciliação e projeção local |

## Paridade operacional com o legado

| Área             | Situação no vHUB                                                 | Falta para substituir o legado                                               |
| ---------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| WhatsApp Web     | QR, sessão, entrada, outbox unitária e cardápio com texto/imagem | piloto do menu com mídia, reset e restauração                                |
| Consumer         | cópia Drive, restauração isolada, extração e projeção local      | reconciliação com snapshot real e agenda                                     |
| Campanhas        | regras do wizard caracterizadas                                  | seleção individual, teste, confirmação, fila durável e envio real            |
| Cobrança         | regra assistida definida                                         | alertas financeiros reais e envio cordial somente por confirmação individual |
| Atendimento e IA | menu textual real, preferências, handoff e credenciais locais    | Consumer, memória limitada e provedores de IA                                |
| Dashboard        | shell navegável                                                  | indicadores reais e frescor dos dados Consumer                               |
| Distribuição     | executável e instalador locais gerados                           | assinatura, instalação e recuperação ensaiadas                               |
| Dependências     | runtime sem alerta conhecido em `npm audit --omit=dev`           | atualizar tooling com 6 alertas altos e 2 críticos sem quebra                |

Esta matriz não equivale a uma porcentagem de prontidão. A substituição exige evidência funcional e
comparação de resultados com o legado para cada área, além dos testes automatizados.

## Prontidão operacional

O projeto **não está 100% pronto para produção nem substitui integralmente o legado**. Não existe
amostra operacional que permita garantir uma porcentagem de confiabilidade. Taxa de aprovação dos
testes automatizados não é taxa de prontidão do produto.

A auditoria de 2026-10-07 não encontrou vulnerabilidade nas dependências de produção. O tooling de
desenvolvimento ainda possui 6 alertas altos e 2 críticos; a correção indicada pelo npm exige versões
principais incompatíveis de Vitest e plugins de lint. O instalador não deve ser tratado como release
produtiva antes da atualização dedicada, regressão e nova auditoria completa sem alertas altos.

O [piloto de dois celulares](../operations/piloto-whatsapp-dois-celulares.md) já observou pareamento
e entrega manual unitária entre contas próprias. A entrada transacional e o executor unitário de
resposta textual e o cardápio com mídia estão implementados, mas precisam ser observados no piloto real. Reset,
restauração de sessão, importação Consumer, IA, campanhas e recuperação completa permanecem pendentes.

A tela de atendimento possui ação explícita **Gerar QR Code e conectar**, sem campo de identificador
de loja, e mantém uma área visível para o QR antes da conexão. A sessão usa `LocalAuth` associado à
loja ativa resolvida no processo principal e é restaurada enquanto o WhatsApp a reconhecer. A tela
Configurações permite salvar/remover Gemini e OpenAI no cofre local; isso ainda não habilita chamadas
de IA.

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
pela outbox local, sem retry automático. O cardápio aceita texto e imagem controlada. Ele não habilita
campanha, cobrança, retenção, consulta financeira real ou IA. Na fonte Consumer, consulta a pasta
pública configurada, prepara o snapshot, restaura uma cópia isolada e projeta os grupos contratados
em SQLite; não acessa a base Firebird de produção.

A validação de download é efêmera: mede bytes e SHA-256 em arquivo temporário e o remove antes de
retornar. A preparação de snapshot é uma ação distinta, que guarda a cópia bruta validada no perfil
local da loja com o último arquivo e, por até sete dias, o anterior. A projeção ainda exige
reconciliação de contagens e resultados contra um snapshot Consumer real autorizado.

## Retomada recomendada

Validar menu e cardápio com mídia no piloto e reconciliar os grupos Consumer projetados. Memória
limitada, limites de IA e recuperação antecedem os providers;
campanhas continuam separadas e bloqueadas até sua fila, seleção e confirmação estarem implementadas.
