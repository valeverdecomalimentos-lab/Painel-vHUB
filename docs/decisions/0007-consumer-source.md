# ADR-0007 — Fonte de Dados do Consumer e Firebird

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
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

**Ainda não decidido.**

### Proposta técnica para o MVP

Adotar **A — snapshot importado** como fonte autorizada inicial, com opção B somente quando a cópia
agendada estiver documentada e autorizada pela loja. O pipeline deve preservar origem, data, hash,
versão de schema, qualidade e resultado da importação.

A opção C não deve ser implementada no MVP. Ela só poderá ser reaberta após ADR específico com
permissão formal do proprietário, usuário Firebird de menor privilégio, teste de concorrência,
limites de consulta, observabilidade, rollback e evidência de que o PDV não será afetado.

A proposta não aceita leitura ao vivo nem autoriza abertura de qualquer base real. O proprietário
deve responder D-03 com a fonte autorizada e a frequência máxima de atualização.

## Consequences

Se A for aceita:

- cardápio, clientes, cobrança e segmentação trabalham com uma versão conhecida dos dados;
- o painel precisa exibir data e origem do snapshot para não sugerir frescor inexistente;
- importação deve ser transacional e recusar snapshot vazio ou inconsistente;
- atualização manual e restauração precisam de preview, validação e recuperação;
- atendimento deve tratar dado ausente ou desatualizado como estado explícito.

Se B for aceita:

- a agenda, janela e origem da cópia tornam-se configuração auditável;
- falha de captura não pode aposentar silenciosamente o snapshot anterior;
- é necessário distinguir “última captura” de “última importação válida”.

Se C for aceita no futuro:

- acesso read-only, timeout, circuit breaker e limite de linhas são obrigatórios;
- nenhuma escrita de reconciliação ocorre durante uma leitura;
- schema fingerprint e compatibilidade por versão bloqueiam interpretação silenciosamente errada;
- credencial, rede e indisponibilidade passam a ser risco de operação do PDV.

## Rejected Alternatives

Nenhuma opção foi rejeitada definitivamente; o status é **Proposto**. A leitura ao vivo é apenas
adiada para proteger o MVP até existir evidência operacional suficiente.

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
