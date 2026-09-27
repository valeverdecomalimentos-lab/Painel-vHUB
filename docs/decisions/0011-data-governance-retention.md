# ADR-0011 — Governança, Retenção e Exclusão de Dados

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §14, §16, §30, §38, §73, §98, §103

## Context

O vHUB poderá tratar contatos, histórico de compras, cobranças, mensagens, consentimentos,
credenciais e registros de auditoria. O legado não define uma política verificável de retenção,
exportação, exclusão ou restauração. A decisão precisa separar dados operacionais, segredos e
evidências de auditoria, sem apagar dados por falha de licença ou indisponibilidade temporária.

## Problem

Como governar ciclo de vida, acesso, exportação, exclusão e restauração sem perder rastreabilidade
nem manter dados pessoais além do necessário?

## Options

- **A — Retenção fixa local:** cada categoria tem prazo configurado na instalação.
- **B — Retenção gerenciada pelo vHUB:** políticas centralizadas e execução por serviço remoto.
- **C — Política híbrida:** regras locais auditáveis, limites mínimos do produto e revisão do titular.
- **D — Preservação integral:** manter tudo indefinidamente para facilitar suporte e auditoria.

## Evaluation

| Critério                    | A     | B     | C     | D     |
| --------------------------- | ----- | ----- | ----- | ----- |
| Operação offline            | Alta  | Baixa | Alta  | Alta  |
| Controle comercial          | Médio | Alto  | Alto  | Baixo |
| Risco de retenção excessiva | Médio | Baixo | Baixo | Alto  |
| Complexidade                | Baixa | Alta  | Média | Baixa |
| Auditoria e restauração     | Média | Alta  | Alta  | Alta  |

## Decision

Pendente de confirmação. Proposta técnica: **C**, com políticas por categoria, exportação explícita,
exclusão com confirmação e trilha de auditoria não sensível. Segredos devem ser revogados ou
substituídos, não exportados em claro. Restauração deve preservar a versão e origem do backup.

## Consequences

Será necessário classificar dados, registrar finalidade, aplicar autorização por função, auditar
exportações/exclusões e testar restauração. A exclusão pode exigir retenção mínima de evidência
técnica não identificável; os prazos e responsáveis ainda precisam ser definidos pelo proprietário.

## Rejected Alternatives

Nenhuma opção foi rejeitada enquanto a decisão estiver pendente.

## Migration Impact

Importações do Consumer devem registrar origem e data. Dados sem finalidade ou consentimento
conhecidos entram em estado de revisão, não em campanhas automáticas.

## Future Revisit Conditions

Reabrir se houver nova categoria de dado sensível, exigência contratual/regulatória, incidente de
privacidade ou mudança no provedor de backup.
