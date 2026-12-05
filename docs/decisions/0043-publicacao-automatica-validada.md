# ADR-0043 — Publicação automática local de commits validados

- **Status:** Aceito pelo proprietário nesta sessão
- **Data:** 2026-12-05
- **Decisores:** proprietário do projeto
- **Códice:** §15, §23, §30, §69, §72–§73, §95–§97

## Context

O repositório já valida commits no pre-commit e executa verificações no pre-push, mas o envio
depende de uma ação manual. A CI do GitHub só dispara em `main` e em pull requests para `main`.
Uma tarefa agendada no GitHub não tem acesso ao diretório local e, portanto, não recupera arquivos
ou commits que ainda não foram publicados.

Durante esta decisão, a branch `painel/consumer-v2` tinha commits locais não publicados e a árvore
estava suja. A automação só publica quando as alterações estão commitadas e validadas.

## Problem

Como reduzir pushes esquecidos sem publicar alterações incompletas, trabalho alheio ou a branch
principal?

## Options

- A — Hook local após commit, validação completa no pre-push e tarefa diária local de recuperação.
- B — Workflow agendado no GitHub para tentar sincronizar o repositório.
- C — Skill que cria commits automaticamente a partir de toda a árvore de trabalho e os envia.

## Evaluation

| Critério               | A — hook e tarefa local                                   | B — agenda no GitHub                                   | C — commit automático da árvore               |
| ---------------------- | --------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------- |
| Prós                   | Atua no clone real e reutiliza credenciais Git existentes | Independente do computador local                       | Menos ações manuais                           |
| Contras                | Exige usuário conectado; não salva alterações sem commit  | Não enxerga o estado local nem corrige commits locais  | Pode agrupar ou publicar trabalho inacabado   |
| Custo                  | Baixo; usa Git e Task Scheduler do Windows                | Baixo, mas não resolve o problema                      | Baixo inicialmente; alto custo de recuperação |
| Risco                  | Baixo com guardas e push fast-forward                     | Push redundante ou sem efeito                          | Alto risco de vazamento e publicação indevida |
| Complexidade           | Moderada; hook, script e tarefa local                     | Baixa configuração, incompatível com o objetivo        | Moderada; classificação e staging frágeis     |
| Performance            | Validação completa antes de cada push                     | Consome execução sem acesso aos commits locais         | Pode validar a árvore inteira a cada sessão   |
| Segurança              | Sem PAT novo; bloqueia árvore suja e limita à branch v2   | Dependeria de credencial no runner para alterar código | Aumenta superfície de exposição de arquivos   |
| Manutenibilidade       | Regras em um script reutilizado pelo hook e tarefa        | Mantém duas rotinas, uma sem utilidade local           | Regras dependem da interpretação da skill     |
| Migração               | Ativação imediata após sincronizar o baseline local       | Não migra commits ainda locais                         | Pode publicar imediatamente trabalho pendente |
| Compatibilidade futura | Específica a clones Windows; Git continua portátil        | Boa para artefatos já remotos, não para workspace      | Sensível a agentes e formatos de skills       |

## Decision

Adotar A. Depois de cada commit, o hook tenta publicar automaticamente; o pre-push executa
`npm run verify`. Uma tarefa do Windows tenta novamente diariamente às 20:00 usando a mesma
verificação. Uma skill documenta a recuperação manual e a conferência remota via GitHub MCP.

O script só envia commits já feitos na branch `painel/consumer-v2` quando a árvore está limpa e
o upstream é `origin/painel/consumer-v2`. O push é direcionado explicitamente à branch v2; o Git
recusa divergências sem force push. A rotina não cria commits ou branches e não faz merge. A CI
do GitHub passa a executar em pushes de qualquer branch; pull requests continuam direcionados a
`main`.

## Consequences

Commits importantes podem chegar ao GitHub após cada commit, e a tentativa diária recupera uma
falha temporária de conexão. A validação completa pode atrasar a publicação. Alterações não
commitadas nunca são backup; computador desligado ou usuário desconectado adiam a rotina.
Conflito remoto exige sincronização manual. A automação não aguarda a CI remota nem garante que
ela fique verde.

## Rejected Alternatives

- Agenda no GitHub: o runner não pode acessar alterações nem commits não enviados do clone local.
- Commit/staging automático da árvore: pode misturar tarefas, incluir segredos ou publicar
  trabalho incompleto; não é uma forma aceitável de backup.
- Push automático para `main` ou merge automático: contorna revisão e não foi autorizado.

## Migration Impact

O hook pre-push passa a executar o gate completo existente (`npm run verify`); o post-commit e a
tarefa local chamam um script único e seguro. A CI é habilitada em todas as branches. O estado
local observado nesta decisão permanece sem publicação imediata: a árvore está suja, portanto
o hook e a tarefa diária não enviam os commits nem as alterações locais.

## Future Revisit Conditions

Reavaliar se o desenvolvimento passar a ocorrer em mais de um clone ativo por pessoa, se pushes
automáticos forem exigidos em máquinas sem Windows, ou se mais de um commit pendente se tornar o
caso normal. Nesses casos, considerar fila de PRs e gates remotos antes de qualquer merge.
