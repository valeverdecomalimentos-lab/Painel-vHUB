# AGENTS.md

Instruções para qualquer agente de código (Claude Code, Codex, Cursor, Copilot, Gemini CLI).

**Leia `CLAUDE.md` primeiro** — ele é o protocolo operacional completo e vale para todos os
agentes, não só para o Claude. Este arquivo existe apenas para agentes que procuram por
`AGENTS.md` por convenção.

## Resumo executável

1. Governo: `arc.md` (Códice Arquitetural). Em conflito, o Códice vence.
2. Fase atual: **Discovery**. Não escreva código de domínio.
3. Antes de editar: §65 read-before-write, §66 search-before-create, §67 impact-before-change.
4. Antes de commitar: `npm run verify`.
5. Direção de dependência (§57) é verificada por máquina: `npm run arch:check`.
6. Pare e pergunte nos gatilhos do §98 (dado financeiro, perda de dado, breaking change,
   segurança, política de envio, credenciais).
7. `C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas` é legado **somente leitura**.
