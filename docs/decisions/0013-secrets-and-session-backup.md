# ADR-0013 — Backup de Segredos e Sessão

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §14, §16, §30, §38, §73, §98, §103

## Context

O cliente precisa configurar chaves de IA, caminhos de backup, credenciais de provedores e sessão
do WhatsApp pelo front-end. Esses valores não podem aparecer em Git, logs, diagnósticos ou backup
comum. A perda do dispositivo deve ter recuperação controlada, sem transformar o backup em cópia
de segredos reutilizáveis.

## Problem

Quais dados podem ser copiados, como os segredos são protegidos e como uma instalação é recuperada
ou revogada após perda do dispositivo?

## Options

- **A — Backup completo local:** exporta configuração e segredos protegidos por senha do cliente.
- **B — Segredos nunca exportados:** somente configuração não sensível é restaurável; segredos são
  redigitados e sessões são revogadas.
- **C — Cofre externo:** segredos ficam em um provedor externo e o vHUB guarda apenas referências.
- **D — Backup híbrido:** configuração é exportável; segredos usam cofre local protegido e fluxo
  explícito de recuperação/rotação.

## Evaluation

| Critério               | A     | B     | C     | D     |
| ---------------------- | ----- | ----- | ----- | ----- |
| Operação offline       | Alta  | Alta  | Baixa | Alta  |
| Risco de vazamento     | Alto  | Baixo | Médio | Baixo |
| Recuperação do cliente | Alta  | Baixa | Média | Alta  |
| Complexidade           | Média | Baixa | Alta  | Alta  |
| Revogação e rotação    | Média | Alta  | Alta  | Alta  |

## Decision

Pendente de confirmação. Proposta técnica: **D**, com separação entre configuração e segredo,
criptografia em repouso, redaction de logs, rotação, revogação por instalação e reautenticação para
exportar. A sessão do WhatsApp deve ser tratada como segredo revogável; não deve ser incluída em
diagnóstico automático.

## Consequences

Será necessário definir um mecanismo de proteção local, recuperação assistida, invalidação de
dispositivo e testes de restauração. O produto deve mostrar ao cliente o que será exportado antes
de gerar qualquer arquivo.

## Rejected Alternatives

Nenhuma opção foi rejeitada enquanto a decisão estiver pendente.

## Migration Impact

Valores existentes no legado devem ser detectados sem serem impressos. A migração deve exigir
redigitação ou importação explícita em cofre, com registro de origem e rotação recomendada.

## Future Revisit Conditions

Reabrir se o provedor de WhatsApp alterar o formato de sessão, se o cofre escolhido deixar de ser
suportado ou se houver incidente envolvendo segredo exportado.
