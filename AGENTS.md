# AGENTS.md

Instruções para qualquer agente de código (Claude Code, Codex, Cursor, Copilot, Gemini CLI).

**Leia `CLAUDE.md` primeiro** — ele é o protocolo operacional completo e vale para todos os
agentes, não só para o Claude. Este arquivo existe apenas para agentes que procuram por
`AGENTS.md` por convenção.

Depois leia `docs/ai/PROJECT-CONTEXT.md` para identidade, estado e fontes de verdade do produto.

## Resumo executável

1. Governo: `arc.md` (Códice Arquitetural). Em conflito, o Códice vence.
2. Fase atual: **implementação incremental**. Domínio puro, contratos e fakes estão autorizados;
   efeitos externos exigem seus gates e testes.
3. Antes de editar: §65 read-before-write, §66 search-before-create, §67 impact-before-change.
4. Antes de commitar: `npm run verify`.
5. Direção de dependência (§57) é verificada por máquina: `npm run arch:check`.
6. Pare e pergunte nos gatilhos do §98 (dado financeiro, perda de dado, breaking change,
   segurança, política de envio, credenciais).
7. `C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas` é legado **somente leitura**.
8. Sempre manter todos os arquivos limpos sem comentarios com mas de 2 linhas, sempre preferirir comentarios curtos e objetivos.
9. Manter Nomeclatura semantica coesa em pt-br assim como os comentarios para melhor legibilidade e manutenção.
10. Produto multi-loja: Vale Verde é apenas um exemplo real do legado. O Painel vHUB atende lojas que usam o Consumer como PDV principal; nome, logotipo, ícone e características visuais devem ser configuráveis por loja/instalação. Não presumir multi-tenancy simultânea sem decisão registrada. O ícone oficial será fornecido pelo usuário como `Void-Cla` (vHUB); não gerar ou substituir o ativo antes do seu recebimento.
