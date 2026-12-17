# GitHub MCP e commits locais

> Configuração operacional para desenvolvimento. Nenhum segredo deste procedimento entra no repositório.

## O que já está configurado

- O repositório possui o endpoint oficial `https://api.githubcopilot.com/mcp/` em `.mcp.json`,
  sem credenciais, para clientes compatíveis com OAuth.
- A configuração do Codex em `.codex/config.toml` lê um PAT da variável de ambiente
  `GITHUB_MCP_PAT`. O token não foi criado, lido nem gravado pelo projeto.
- Commits locais continuam no Git/GitHub Desktop. O MCP atende operações remotas; ele não
  substitui `git commit` nem os hooks de qualidade.

## Criar um token com o menor acesso necessário

Prefira um **fine-grained personal access token**. No GitHub: avatar → **Settings** →
**Developer settings** → **Personal access tokens** → **Fine-grained tokens** →
**Generate new token**.

Preencha assim:

1. Nome: `Codex Painel-vHUB`.
2. Expiração curta, por exemplo 30 ou 90 dias.
3. _Resource owner_: a conta ou organização que possui `Painel-vHUB`.
4. _Repository access_: **Only select repositories** e selecione somente `Painel-vHUB`.
5. Em _Repository permissions_, selecione apenas **Contents: Read and write** para operações
   de arquivos e commits remotos. Adicione permissões de Issues, Pull requests ou Actions
   somente quando uma tarefa futura realmente exigir.
6. Gere e copie o token uma única vez. Não cole o valor nesta conversa, em arquivos do projeto,
   na mensagem de commit ou no terminal como argumento.

Organizações podem exigir aprovação do token; nesse caso, aguarde o administrador aprová-lo.

## Salvar o token no Windows

Abra **Configurações do Windows** → **Sistema** → **Sobre** → **Configurações avançadas do
sistema** → **Variáveis de Ambiente**. Em _Variáveis de usuário_, crie:

```text
Nome: GITHUB_MCP_PAT
Valor: <o token que o GitHub mostrou uma única vez>
```

Feche e reabra o VS Code/Codex depois de salvar. Não use `setx` com o token: ele pode deixar o
segredo no histórico do terminal. Para confirmar somente que a variável existe, sem mostrá-la:

```powershell
if ([Environment]::GetEnvironmentVariable('GITHUB_MCP_PAT', 'User')) { 'configurada' } else { 'ausente' }
```

Reinicie o Codex e abra `/mcp`; o servidor `github` deve aparecer ativo. O Codex lê a configuração
do projeto em `.codex/config.toml`, mas o valor da credencial permanece somente no ambiente local.

## Commit e publicação normais

O fluxo local é sempre:

```powershell
npm run verify
git status --short
git add <arquivos-intencionais>
git commit -m "tipo: resumo curto"
```

O hook de pre-commit executa formatação, lint e varredura de segredos. O post-commit tenta
publicar commits na branch `painel/consumer-v2`. O pre-push executa `npm run verify`; se falhar,
os commits permanecem locais. Não use `--no-verify`.

### Recuperar um push esquecido

Uma tarefa do Windows tenta novamente diariamente às 20h, enquanto o usuário estiver conectado.
Para registrá-la ou atualizá-la para este clone:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-auto-push.ps1
```

Ela usa a autenticação Git já configurada no Windows; não armazena PAT ou senha. A tarefa chama
o mesmo verificador do post-commit e só envia commits da branch `painel/consumer-v2` quando a
árvore está limpa e o upstream é `origin/painel/consumer-v2`. Ela não cria commits ou branches,
nem envia arquivos não commitados. O Git recusa conflitos sem force push.
Computador desligado ou sem usuário conectado adia a tentativa; o Windows tenta executá-la
quando possível. Para removê-la:

```powershell
Unregister-ScheduledTask -TaskName "Painel-vHUB Auto Push" -Confirm:$false
```

Árvore suja, branch/upstream diferentes ou conflito bloqueiam o envio; sincronize e revise.
Alterações não commitadas não são salvas no GitHub; os bloqueios ficam visíveis no hook e no
Histórico do Agendador. A automação não faz merge. Cada push inicia a CI do GitHub em qualquer
branch; pull requests continuam validados contra `main`. Consulte o resultado em Actions com o
GitHub MCP. O MCP não substitui `git commit` nem os hooks locais.

Se um token vazar, revogue-o imediatamente em GitHub **Settings** → **Developer settings** →
**Personal access tokens**, remova-o da variável do Windows e crie outro token somente se ainda
for necessário.

## Fontes oficiais

- [Configuração do GitHub MCP](https://docs.github.com/en/copilot/how-tos/provide-context/use-mcp-in-your-ide/set-up-the-github-mcp-server)
- [Criação e escopo de fine-grained tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
- [Segurança de credenciais do GitHub](https://docs.github.com/en/rest/authentication/keeping-your-api-credentials-secure)
- [MCP no Codex](https://learn.chatgpt.com/docs/extend/mcp)
