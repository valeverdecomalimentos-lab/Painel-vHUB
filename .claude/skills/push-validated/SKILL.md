---
name: push-validated
description: Publica commits validados na branch painel/consumer-v2 e confere a execução da CI com GitHub MCP.
---

# Publicação segura

Use ao concluir uma implementação validada ou ao recuperar um push que ficou pendente.

1. Leia `git status --short --branch`, `git diff --check` e revise o diff da tarefa.
2. Nunca inclua alterações alheias, dados locais, segredos ou arquivos não revisados.
   Não use `git add -A`; siga a política de auto-commit local definida em `CLAUDE.md`.
3. Execute `npm run verify`. Corrija falhas da tarefa; não contorne hooks.
4. Se houver alterações intencionais ainda não commitadas, faça um commit pequeno com somente seus caminhos.
   O hook post-commit tentará publicar na branch `painel/consumer-v2`.
5. Se o push não ocorreu, execute `npm run git:push:validated`. O script publica apenas commits
   dessa branch quando a árvore está limpa e o upstream é `origin/painel/consumer-v2`.
   O pre-push executa `npm run verify`; conflitos são recusados pelo Git sem force push.
6. Se qualquer guarda bloquear, explique a condição e pare. Não use `--force`, não altere
   upstreams e não use GitHub MCP `push_files` para contornar os hooks.
7. Após um push confirmado, use GitHub MCP para conferir o commit e a execução da CI. O MCP é
   para o estado remoto; commits e validações locais continuam no Git.

Uma tarefa diária do Windows repete a tentativa às 20:00. Ela não cria commits nem envia
alterações sem commit.
