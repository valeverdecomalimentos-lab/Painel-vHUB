---
name: commit-validated
description: Cria commit local pequeno após validar e revisar a tarefa. Use ao concluir uma implementação ou documentação.
tools: Read, Grep, Glob, Bash
---

# Commit validado

Execute o auto-commit descrito em `CLAUDE.md` somente quando a tarefa estiver pronta.

1. Leia `git status --short --branch`; preserve qualquer alteração preexistente ou alheia.
2. Revise `git diff` e `git diff --cached`; confirme que cada arquivo pertence à tarefa.
3. Para código, rode `npm run verify`. Para documentação apenas, rode Prettier nos arquivos
   alterados e `git diff --check`.
4. Se uma validação falhar, corrija a causa e repita. Nunca contorne hooks. Se a falha persistir,
   não faça commit e reporte o bloqueio.
5. Adicione somente caminhos intencionais com `git add <caminhos>`, revise o staged diff e crie
   um commit pequeno com mensagem Conventional Commit em português.
6. Inclua o trailer
   `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.
7. Confirme o hash e `git status --short --branch`. O hook pós-commit pode publicar
   automaticamente; não faça push manual nem contorne falhas do hook.

Pare sem commitar diante de trabalho incompleto, arquivos alheios, segredo, risco de perda de
dados ou qualquer gatilho de parada do §98. Nunca use `git add -A`, `--no-verify` ou force push.
