# Plano de Migração por Ondas — Painel vHUB (rascunho)

- **Status:** Aceito para ensaios não produtivos
- **Data:** 2026-09-25
- **Pré-condição:** critérios de corte e rollback precisam de ensaio em ambiente descartável
- **Regra:** `Bot-cobrancas` externo permanece somente leitura; nenhuma onda é executada neste estágio

## Objetivo

Migrar conhecimento e dados necessários do legado para o vHUB com rastreabilidade, validação,
rollback e preservação de operação, sem copiar segredos indiscriminadamente nem presumir equivalência
entre regras antigas e novas.

## Princípios

- extrair antes de transformar e transformar antes de carregar;
- preservar origem, versão, checksum, contagem e qualidade;
- separar configuração, dados operacionais, auditoria e segredos;
- executar em ambiente descartável antes de qualquer instalação de cliente;
- manter o legado externo sem escrita e sem alteração de configuração;
- nenhuma campanha é ativada por uma importação; cobrança assistida exige confirmação individual;
- toda onda tem critério de entrada, saída, rollback e responsável.

## Ondas propostas

| Onda                   | Escopo                                                   | Saída                        | Gate de passagem                                  |
| ---------------------- | -------------------------------------------------------- | ---------------------------- | ------------------------------------------------- |
| 0 — inventário         | arquivos, versões, configurações e dependências          | manifesto de origem          | sem segredo exposto e escopo aprovado             |
| 1 — snapshot           | extração autorizada e staging                            | snapshot fechado + relatório | checksum, contagens e qualidade conferidos        |
| 2 — configuração       | marca, timezone, preferências e caminhos                 | configuração versionada      | validação do cliente e sem credencial em claro    |
| 3 — dados operacionais | contatos, consentimentos, catálogo e histórico permitido | estado local reconciliado    | conflitos classificados e opt-out preservado      |
| 4 — sombra             | consultas e fluxos sem envio externo                     | comparação vHUB/legado       | divergências explicadas e sem alteração no legado |
| 5 — piloto             | instalação autorizada com baixa exposição                | métricas e incidentes        | aceite do proprietário e rollback testado         |
| 6 — cutover            | ativação controlada por finalidade                       | operação vHUB                | handoff confirmado e supressão verificada         |
| 7 — estabilização      | observação e suporte                                     | relatório pós-onda           | nenhum incidente aberto crítico                   |

## Dados por categoria

- **Importáveis após validação:** contatos normalizados, preferências conhecidas, catálogo e
  referências operacionais autorizadas.
- **Importáveis somente como evidência:** saldos, lançamentos, mensagens e auditoria, preservando
  origem, retenção e fingerprint.
- **Nunca copiar automaticamente:** chaves, tokens, sessão WhatsApp e segredos; seguir D-10.
- **Desconhecidos:** ficam em quarentena/revisão, nunca entram em campanha por inferência.

## Reconciliação

Cada execução produz contagens de origem, aceitos, rejeitados, duplicados, conflitantes e pendentes.
Conflitos não são resolvidos silenciosamente: recebem motivo, prioridade, decisão e referência ao
registro de origem. Amostras são revisadas antes de fechar o snapshot.

## Cutover e coexistência

- O modo sombra não envia mensagens nem altera cobrança.
- O cutover ocorre por finalidade (atendimento, cardápio e campanha), nunca por atalho global.
- Cobrança assistida possui cutover próprio e só libera envio unitário depois de todos os controles.
- Durante coexistência, uma única autoridade de envio é definida para evitar duplicidade.
- Opt-out registrado em qualquer fluxo bloqueia todo envio correspondente.
- O legado não recebe escrita automática; qualquer operação excepcional exigiria nova autorização.

## Rollback

Rollback significa desativar a capacidade vHUB, restaurar snapshot/configuração anterior e revogar
credenciais/sessões quando necessário. Não significa apagar evidências nem reativar campanhas sem
confirmação. Cada onda deve testar rollback em ambiente descartável antes do piloto.

## Evidências e auditoria

Guardar manifesto, versão do extrator, checksum, logs sanitizados, decisões de conflito, aprovação,
data/timezone e resultado do gate. Exportações devem indicar categorias e campos incluídos.

## Bloqueios

- D-01 define a unidade de isolamento e o alvo da migração.
- D-03 define fonte, frequência e autorização do snapshot Consumer.
- D-04 define preservação, reentrada e supressão de contatos.
- D-07 e D-10 definem retenção, exportação e segredos.
- D-09 permite saldo informativo; qualquer cálculo financeiro não caracterizado continua proibido.

## Próximo uso

Após as decisões, detalhar runbooks por onda, fixtures anonimizados, critérios quantitativos e
responsáveis. Até lá, este plano é somente roteiro de revisão.
