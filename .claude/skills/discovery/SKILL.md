---
name: discovery
description: Executa a Fase 1 do Codice (secoes 94 e 101) sobre o sistema legado Bot-cobrancas e produz docs/00-DISCOVERY-REPORT.md com as 25 secoes exigidas. Use quando o usuario pedir discovery, mapeamento do legado, analise do sistema atual, inventario de funcionalidades ou levantamento de divida tecnica e riscos.
---

# DISCOVERY (§94 Fase 1 · §101)

## Regra absoluta desta fase

**Nenhum código é alterado.** Nem no legado, nem aqui. O entregável é conhecimento.

`C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas` é **somente leitura** — as permissões do
projeto já bloqueiam Write/Edit lá, e isso é proposital (§4).

## Princípio de leitura

> _"A implementação existente é a fonte primária de comportamento observável."_

Não confie em README, nome de arquivo ou comentário. O §5 pede o **congelamento forense**:
como o sistema realmente funciona, não como acreditamos que funciona.

Quando código e documentação divergirem, **registre a divergência** — ela é um achado, não
um detalhe a corrigir em silêncio.

## Ferramentas, nesta ordem

1. **RepoWise** — `get_overview()`, `get_risk()`, `get_dead_code()`, `get_health()`.
   Dá o mapa agregado barato. Se o índice do legado não existir, peça ao usuário
   autorização para rodar `repowise init "<caminho>" --no-prose` (keyless, ~30s) —
   ele escreve um diretório de índice dentro do repo de produção.
2. **Serena** — navegação por símbolo e `find_referencing_symbols` para os pontos que o
   RepoWise apontar como críticos.
3. Leitura direta apenas onde as duas anteriores não bastarem.

Esta ordem existe para respeitar o §76: compreender um módulo sem ingerir o projeto inteiro.

## Achados já confirmados — parta daqui, não repita

- **Firebird não tem driver.** `core/consumer-extractor.js:286` faz `findFirebirdTools()` e
  dá `spawn` em `gbak`/`isql` nativos. Dependência de binário externo do Windows.
- **Duas persistências sem migrations.** `core/database.js` grava blob JSON único
  (`valeverde-db.json`, `version: 3`); `core/consumer-store.js:6` usa `node:sqlite`.
- **Nenhum updater.** Zero `autoUpdater`/`electron-updater`.
- **31 canais IPC sem schema** em `electron-main.js` (931 linhas).
- **God objects:** `layout.css` 4514, `consumer-store.js` 1650, `configuracoes.js` 935,
  `electron-main.js` 931, `consumer-extractor.js` 894.
- **Design tokens em produção:** `dashboard/css/tokens.css` (433 linhas) — ativo, não lixo.

## Entregável: `docs/00-DISCOVERY-REPORT.md`

As 25 seções do §101, nesta ordem, nenhuma vazia:

```
 1. Estado atual                14. Gaps
 2. Arquitetura real            15. Pontos de extensão
 3. Arquitetura aparente        16. Dependências externas
 4. Fluxos reais                17. Segurança
 5. Domínios identificados      18. Performance
 6. Dependências                19. Testes
 7. Acoplamentos                20. CI/CD
 8. Duplicações                 21. Atualização
 9. Código crítico              22. IA
10. Regras de negócio           23. MCP
11. Dívida técnica              24. Dados
12. Riscos                      25. Estratégia de migração preliminar
13. Bugs
```

**Seções 2 e 3 são diferentes de propósito.** "Arquitetura real" é o que o código faz;
"arquitetura aparente" é o que a estrutura de pastas e os nomes sugerem. A distância entre
as duas é o achado mais valioso do Discovery inteiro.

## Regras de qualidade do relatório

- **Toda afirmação cita `arquivo:linha`.** Afirmação sem evidência é palpite, e palpite
  contamina todas as decisões seguintes.
- **Classifique cada componente** (§4): `KEEP` `REFACTOR` `EXTRACT` `REPLACE` `DEPRECATE`
  `REMOVE` `UNKNOWN`, com justificativa. `UNKNOWN` é resposta legítima e honesta.
- **Regra de negócio vs. workaround vs. bug** precisam ser distinguidos. Confundir os três
  é como se perde regra de negócio numa migração.
- **Não invente regra ausente** (§98). Se o comportamento é ambíguo, marque como
  `AMBÍGUO — requer decisão humana` e siga.
- Riscos entram na matriz do §92: Probability, Impact, Severity, Mitigation, Detection,
  Recovery, Owner.

## Ao terminar

1. Registre no knowledge graph (`memory`) as entidades novas: `BusinessRule`, `Risk`,
   `TechnicalDebt`, `Requirement` — e as relações entre elas.
2. Atualize a tabela de entregáveis em `docs/README.md`.
3. Commit `docs:` isolado.
4. **Não avance** para `01-TECHNOLOGY-DECISION.md` sem o usuário revisar o Discovery.
   O §105 é claro: implementação só depois de todas as decisões anteriores.
