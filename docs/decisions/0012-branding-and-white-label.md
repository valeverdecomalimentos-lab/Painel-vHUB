# ADR-0012 — Marca vHUB e Personalização da Loja

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §14, §16, §30, §38, §73, §103

## Context

O vHUB é o produto comercial; Vale Verde é somente a referência do legado. Cada instalação precisa
permitir nome operacional, logotipo, cores, textos e cardápio configuráveis, sem fork do código.
O ícone oficial `Void-Cla` ainda será fornecido pelo proprietário.

## Problem

Quais elementos permanecem identificados como vHUB e quais podem ser personalizados pela loja?

## Options

- **A — Marca vHUB integral:** identidade fixa em toda a interface e comunicação.
- **B — White-label integral:** a loja substitui toda a identidade visível.
- **C — Marca híbrida:** publisher, assinatura, update e suporte identificam vHUB; a experiência
  operacional usa a marca da loja.

## Evaluation

| Critério                              | A     | B     | C     |
| ------------------------------------- | ----- | ----- | ----- |
| Clareza comercial                     | Alta  | Baixa | Alta  |
| Personalização                        | Baixa | Alta  | Alta  |
| Suporte e atualização                 | Alta  | Média | Alta  |
| Complexidade                          | Baixa | Média | Média |
| Risco de confusão de responsabilidade | Baixo | Alto  | Baixo |

## Decision

Pendente de confirmação. Proposta técnica: **C**. A configuração deve ser validada, versionada,
exportável e separada de regras de negócio. Ativos ausentes devem usar fallback seguro; o sistema
não deve gerar ou substituir o ícone oficial antes do recebimento.

## Consequences

Será necessário um contrato de identidade por instalação, validação de assets, preview, fallback,
auditoria de alterações e limites para textos que possam induzir o cliente a erro.

## Rejected Alternatives

Nenhuma opção foi rejeitada enquanto a decisão estiver pendente.

## Migration Impact

O nome e os ativos do legado devem ser importados como configuração inicial, sem hardcode nos
domínios. A instalação deve funcionar com a marca padrão vHUB até a personalização.

## Future Revisit Conditions

Reabrir se houver mudança de modelo comercial, revenda com white-label integral ou exigência de
identificação adicional em distribuição e suporte.
