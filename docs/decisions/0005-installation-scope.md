# ADR-0005 — Escopo de Loja por Instalação

- **Status:** Aceito
- **Data:** 2026-09-27
- **Decisores:** proprietário do projeto
- **Códice:** §30, §73, §98, §103

## Context

O legado opera como uma instalação de uma loja, mas o Painel vHUB será comercializado para várias
empresas que usam o Consumer. O produto precisa manter mais de uma loja configurada na mesma
instalação sem permitir operações simultâneas. Essa escolha afeta persistência, permissões, branding,
sessão WhatsApp, backups, licenciamento, suporte e atualização.

O `ContextoOperacional` evita mistura de dados e identifica explicitamente a única loja ativa. Este
ADR define o limite escolhido; ele não autoriza multi-tenancy simultânea.

## Problem

Qual escopo de lojas uma instalação comercial do Painel vHUB deve suportar no primeiro produto?

## Options

- **A — Uma loja por instalação:** cada instalação possui uma loja ativa e seu conjunto isolado de
  dados, credenciais, sessão e identidade.
- **B — Várias lojas simultâneas:** uma instalação administra várias lojas isoladas, com seleção,
  permissões, sessões e filas independentes.
- **C — Várias lojas configuradas, uma ativa:** a instalação pode guardar mais de uma loja, mas
  somente uma opera por vez; a troca exige validação e troca de contexto.

## Evaluation

| Critério                     | A — uma loja   | B — várias simultâneas | C — várias, uma ativa |
| ---------------------------- | -------------- | ---------------------- | --------------------- |
| Complexidade do primeiro MVP | baixa          | alta                   | média                 |
| Isolamento de dados          | forte          | exige enforcement      | forte se validado     |
| Sessão WhatsApp              | simples        | uma por loja           | troca controlada      |
| Branding                     | direto         | contexto por loja      | contexto por ativa    |
| Backup e recuperação         | simples        | particionados          | particionados         |
| Licenciamento                | por instalação | por loja/instalação    | precisa de regra      |
| Suporte em campo             | previsível     | mais estados           | troca pode confundir  |
| Evolução para multi-loja     | migração       | já resolvida           | caminho intermediário |
| Risco de vazamento cruzado   | menor          | maior superfície       | médio                 |

## Decision

Adotar a opção **C — várias lojas configuradas, uma ativa**. Uma instalação pode manter várias
configurações de loja, mas somente uma opera por vez. A troca exige validação e troca explícita de
contexto; não existe operação, fila ou sessão simultânea entre lojas.

## Consequences

- configuração, dados, credenciais, sessão, fila e identidade pertencem ao contexto de uma loja;
- troca de loja exige encerramento ou suspensão segura dos adapters ativos;
- nenhum job pendente pode continuar com o contexto anterior após a troca;
- o UX precisa tornar a loja ativa sempre visível;
- testes de isolamento entre lojas são bloqueadores de release;
- as regras operacionais aceitas pertencem a
  [`docs/domains/instalacao.md`](../domains/instalacao.md).

## Rejected Alternatives

As opções A e B não atendem ao escopo comercial escolhido: A exige uma instalação por loja; B cria
operação simultânea que não foi solicitada.

## Migration Impact

Todo contrato deve receber um `ContextoOperacional` explícito. Persistência, filas, sessões, backup,
logs e diagnósticos devem ser particionados por loja, mesmo quando apenas uma estiver ativa.

## Future Revisit Conditions

Reabrir se ocorrer qualquer uma destas condições:

1. o plano comercial exigir operação simultânea de duas ou mais lojas;
2. uma conta de WhatsApp precisar atender várias lojas ao mesmo tempo;
3. a operação centralizada entre dispositivos exigir sincronização ou autorização remota;
4. o isolamento atual não atender aos requisitos de auditoria, suporte ou recuperação.
