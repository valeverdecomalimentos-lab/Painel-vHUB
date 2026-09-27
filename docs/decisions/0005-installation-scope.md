# ADR-0005 — Escopo de Loja por Instalação

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §30, §73, §98, §103

## Context

O legado opera como uma instalação de uma loja, mas o Painel vHUB será comercializado para várias
empresas que usam o Consumer. A arquitetura ainda não sabe se cada instalação conterá uma loja ou
várias lojas. Essa escolha afeta persistência, permissões, branding, sessão WhatsApp, backups,
licenciamento, suporte e atualização.

O documento alvo criou uma costura de `ContextoOperacional` para evitar misturar dados enquanto a
decisão não existe. Este ADR não transforma essa costura em multi-tenancy nem em single-tenancy:
registra as opções reais para o proprietário escolher.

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

**Ainda não decidido.**

### Proposta técnica para o MVP

Usar a opção **A — uma loja por instalação**, mantendo `ContextoOperacional` como fronteira
explícita para que a opção C ou B possa ser adicionada por migração documentada. Essa proposta reduz
o raio de falha, simplifica a sessão WhatsApp e evita cobrar ou misturar dados de várias lojas antes
de existirem permissões e auditoria maduras.

A proposta não está aceita. O proprietário deve confirmar A, B, C ou apresentar uma quarta regra
operacional antes de fechar `02-TARGET-ARCHITECTURE.md` e `05-DATA-ARCHITECTURE.md`.

## Consequences

Se A for aceita:

- configuração, dados, credenciais, sessão, fila e identidade pertencem a uma loja;
- o instalador e o suporte ficam mais simples;
- multi-loja futuro exige migration e ADR, não pode ser improvisado;
- o produto não deve criar tabelas de tenant sem necessidade do MVP;
- uma empresa com várias lojas poderá precisar de instalações separadas.

Se B for aceita:

- cada caso de uso deve carregar contexto e autorização de loja;
- filas, sessões, backups, auditoria e limites de IA precisam de partição obrigatória;
- um bug de autorização pode cruzar lojas, portanto testes de isolamento são release-blocking;
- licenciamento e suporte precisam operar em dois níveis.

Se C for aceita:

- troca de loja exige encerramento ou suspensão segura dos adapters ativos;
- nenhum job pendente pode continuar com o contexto anterior sem confirmação;
- o UX precisa tornar a loja ativa sempre visível.

## Rejected Alternatives

Nenhuma opção foi rejeitada; o status é **Proposto** e a escolha pertence ao proprietário.

## Migration Impact

Enquanto pendente, todos os contratos devem receber um `ContextoOperacional` abstrato sem assumir
identificador de multi-tenancy. A persistência definitiva, o licenciamento e o modelo de permissões
ficam bloqueados. Não há migração de dados autorizada.

## Future Revisit Conditions

Reabrir após aceite se ocorrer qualquer uma destas condições:

1. o plano comercial exigir várias lojas no mesmo dispositivo;
2. custo de instalações separadas superar o limite operacional definido pela vHUB;
3. sessões WhatsApp oficiais permitirem um modelo de conta diferente;
4. auditoria e autorização por loja estiverem implementadas e cobertas por testes de isolamento;
5. suporte ou licenciamento exigirem troca de contexto sem reinstalação.
