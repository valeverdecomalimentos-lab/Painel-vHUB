# Armadilha: `ELECTRON_RUN_AS_NODE`

**Sintoma.** O app não sobe, ou sobe sem janela, e o erro reclama do módulo `electron`:

```
SyntaxError: The requested module 'electron' does not provide an export named 'BrowserWindow'
TypeError: Cannot read properties of undefined (reading 'isPackaged')
```

**Causa.** A variável de ambiente `ELECTRON_RUN_AS_NODE=1` faz o binário do Electron rodar
como **Node puro**: sem `app`, sem janela, e com o módulo `electron` resolvendo para um
objeto vazio. Nenhuma das duas mensagens acima aponta para a causa real, e é fácil perder
horas "consertando" o estilo do import — que está correto.

Confirmação em um comando:

```bash
node_modules/electron/dist/electron.exe -e "console.log(process.env.ELECTRON_RUN_AS_NODE, process.type)"
```

Se imprimir `1 undefined`, é isso. Rodando como app de verdade, `process.type` é `'browser'`.

**Quem seta isso.** Ambientes de editor. A extensão do VS Code exporta a variável para os
terminais integrados, então o problema aparece no terminal do editor e some no PowerShell
comum — o que reforça a impressão errada de que "é o código".

**Correção adotada.** `tests/e2e/smoke.electron.spec.ts` remove a variável do ambiente antes
de `electron.launch()`. Isso é obrigatório, não conveniência: sem isso o E2E fica vermelho
em qualquer máquina com o VS Code aberto, incluindo a sua.

Para rodar o app à mão fora dos testes:

```bash
# bash
ELECTRON_RUN_AS_NODE= npm run dev

# PowerShell
$env:ELECTRON_RUN_AS_NODE=$null; npm run dev
```

**O que NÃO fazer.** Não troque `import { app } from 'electron'` por import default para
"resolver" isso. O named import é a forma documentada para main process em ESM e funciona
corretamente — o problema nunca esteve ali.

**Correção adotada (parte 2).** `scripts/electron-vite.mjs` remove a variável antes de
lançar o `electron-vite`, e `dev`, `start` e `build` passam por ele. Corrigir só o E2E não
bastava: `npm run dev` é o primeiro comando que alguém roda no projeto, e ele falhava com
`SyntaxError: ... does not provide an export named 'BrowserWindow'` — mensagem que aponta
para o import, não para a variável de ambiente.
