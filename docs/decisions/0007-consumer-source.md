# ADR-0007 — Fonte de Dados do Consumer e Firebird

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28
- **Decisores:** proprietário do projeto — direção confirmada, parâmetros pendentes
- **Códice:** §30, §31, §47, §73, §98, §103

## Context

O legado restaura backups ou consulta cópias isoladas do Firebird antes de extrair clientes,
produtos, pedidos, itens, pagamentos, conta-corrente e entregas. Não existe integração viva com a
base do Consumer em produção. A extração depende de binários Firebird do Windows e de um snapshot
validado antes de persistir no SQLite local.

O usuário deseja preservar integralmente os dados do Consumer e, se possível, trabalhar ao vivo no
Firebird. Isso envolve risco crítico de concorrência, credenciais, performance, bloqueio do PDV,
corrupção, atualização de schema e responsabilidade por dados financeiros.

## Problem

Qual fonte de dados o Painel vHUB deve usar no MVP e em que condições uma leitura ao vivo poderá ser
avaliada sem colocar o Consumer de produção em risco?

## Options

- **A — Snapshot importado:** backup local ou Drive é restaurado em área temporária, extraído,
  validado e gravado como snapshot canônico local.
- **B — Snapshot agendado autorizado:** uma cópia operacional autorizada é capturada em intervalo
  definido e passa pelo mesmo pipeline isolado da opção A.
- **C — Leitura ao vivo somente leitura:** conexão direta a uma base autorizada, com driver,
  usuário read-only, limites, janela, timeout, fingerprint de schema e plano de interrupção.
- **D — Réplica intermediária:** um processo ou serviço autorizado replica dados do Consumer para uma
  fonte própria, sem o painel consultar a base principal diretamente.

## Evaluation

| Critério                   | A — snapshot          | B — agendado     | C — ao vivo    | D — réplica        |
| -------------------------- | --------------------- | ---------------- | -------------- | ------------------ |
| Risco ao PDV               | menor                 | baixo            | crítico        | baixo              |
| Frescor dos dados          | depende da importação | configurável     | máximo         | configurável       |
| Complexidade do MVP        | baixa                 | média            | alta           | alta               |
| Recuperação e auditoria    | forte                 | forte            | exige desenho  | forte              |
| Compatibilidade com legado | alta                  | alta             | baixa          | média              |
| Credenciais sensíveis      | arquivo/Drive         | fonte autorizada | conexão direta | serviço            |
| Escala de dados            | local                 | local            | depende do PDV | depende da réplica |
| Dependência de rede        | opcional              | variável         | alta           | alta               |
| Risco de schema mudar      | controlável           | controlável      | imediato       | controlável        |

## Decision

Adotar **B — snapshot agendado autorizado** no MVP. Cada loja
informa sua própria pasta do Google Drive; o sistema seleciona e importa o backup válido mais recente.
O link fornecido pelo proprietário comprova o formato usado na operação, mas não será constante,
fixture ou padrão do produto.

O Drive também será o fallback operacional quando uma futura leitura Firebird autorizada estiver
indisponível ou desligada. A opção C permanece bloqueada até existirem usuário de menor privilégio,
janela, driver, teste de concorrência, limites, observabilidade e rollback.

O MVP usa pasta pública compartilhada por link e intervalo padrão de 30 minutos, ambos configuráveis
por loja. As regras caracterizadas pertencem a
[`docs/domains/fonte-consumer.md`](../domains/fonte-consumer.md). Autenticação do Drive, leitura ao
vivo e gatilhos automáticos de retorno ao Firebird ficam como expansões futuras.

## Consequences

O [ADR-0016](0016-validade-consumer-e-pedidos-assistidos.md), confirmado em 2026-10-10,
acrescenta validade financeira de origem e acompanhamento diário com aviso. A importação agendada
de 30 minutos permanece alvo separado, não uma capacidade ativa deste acompanhamento.

- cardápio, clientes, cobrança e segmentação trabalham com uma versão conhecida dos dados;
- o painel precisa exibir data e origem do snapshot para não sugerir frescor inexistente;
- importação deve ser transacional e recusar snapshot vazio ou inconsistente;
- a agenda, janela, pasta e origem tornam-se configuração auditável por loja;
- falha de captura não pode aposentar silenciosamente o snapshot anterior;
- é necessário distinguir “última verificação” de “última importação válida”;
- o fallback registra qual fonte produziu cada snapshot;
- atendimento deve tratar dado ausente ou desatualizado como estado explícito.

Se C for aceita no futuro:

- acesso read-only, timeout, circuit breaker e limite de linhas são obrigatórios;
- nenhuma escrita de reconciliação ocorre durante uma leitura;
- schema fingerprint e compatibilidade por versão bloqueiam interpretação silenciosamente errada;
- credencial, rede e indisponibilidade passam a ser risco de operação do PDV.

## Rejected Alternatives

As opções A e D não são a fonte automática principal do MVP. A leitura ao vivo da opção C é adiada
até existir evidência operacional suficiente para não colocar o PDV em risco.

## Migration Impact

O importador atual deve ser tratado como evidência e caracterizado antes da substituição. O novo
pipeline deve manter fixtures sintéticas, snapshots versionados sem PII e relatórios de divergência.
Não copiar backups reais para o Git, para testes remotos ou para ferramentas de IA.

O modelo canônico precisa permitir reprocessar um snapshot sem duplicar clientes, pedidos ou
pagamentos. A origem não pode ser apagada até a validação e a retenção definida em `D-07`.

## Future Revisit Conditions

Reabrir este ADR se ocorrer qualquer uma destas condições:

1. a loja fornecer réplica ou cópia read-only formalmente autorizada;
2. o frescor do snapshot impedir um caso de uso comercial validado;
3. houver driver e contrato de schema estáveis para a versão Consumer usada;
4. testes comprovarem que consultas não interferem no PDV;
5. existir plano de recuperação para queda, corrupção, credencial e mudança de schema.
