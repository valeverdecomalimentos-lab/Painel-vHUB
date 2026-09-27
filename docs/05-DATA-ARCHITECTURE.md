# Arquitetura de Dados — Painel vHUB (rascunho para revisão)

- **Status:** Rascunho não normativo
- **Data:** 2026-09-25
- **Pré-condição:** D-01, D-03, D-07, D-09 e D-10 aguardam confirmação
- **Regra:** não criar schema, migration ou importação com base apenas neste documento

## Objetivo

Definir uma estratégia de dados local, auditável e recuperável para uma instalação vHUB, sem misturar
estado operacional, snapshots do Consumer, segredos ou artefatos de diagnóstico.

## Compartimentos de dados

| Compartimento      | Conteúdo                                                                           | Propriedades                                                          |
| ------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Estado operacional | contatos, consentimentos, catálogo, campanhas, conversas e referências de cobrança | transacional, versionado e sujeito à política de retenção             |
| Snapshot Consumer  | extração, origem, checksum, qualidade e mapeamentos                                | somente leitura após fechamento; nunca representa escrita no Consumer |
| Segredos           | chaves, tokens e referências de sessão                                             | cofre separado, criptografado e redigido em logs                      |
| Auditoria          | ator, ação, correlação, versão e resultado sanitizado                              | append-only lógico; sem segredo ou PII desnecessária                  |
| Diagnóstico        | métricas, saúde de adapters e erros classificados                                  | sanitizado, exportação explícita e prazo próprio                      |
| Backup             | manifesto, versão, checksum e payloads autorizados                                 | restauração validada; segredos seguem D-10                            |

## Modelo de consistência

- Casos de uso que alteram consentimento, supressão, campanha ou conversa devem ser transacionais.
- Mensagens e jobs externos usam chave de idempotência e estado de tentativa.
- Snapshots são imutáveis após validação; reconciliação produz relatório antes de aplicar mudanças.
- Falha de adapter não confirma estado de envio nem altera o estado financeiro importado.
- Data/hora usa relógio injetável e timezone da instalação, ainda pendente de D-09.

## Migrações

1. Cada mudança possui versão monotônica, pré-condição, transformação, rollback lógico e checksum.
2. Migração não apaga dados silenciosamente; alterações destrutivas exigem exportação e confirmação.
3. Backup compatível é verificado antes da migração e o resultado é registrado na auditoria.
4. A aplicação só inicia com schema conhecido ou entra em modo de manutenção explícito.
5. Dados do legado são importados por staging, validação e reconciliação, nunca por escrita direta.

## Importação Consumer

```text
fonte autorizada -> staging -> normalização -> validação -> snapshot fechado
                                              \-> relatório de divergências
```

O pipeline deve preservar origem, versão da extração, campos ausentes, contagens e checksum. A
decisão sobre leitura ao vivo ou frequência agendada permanece em D-03.

## Backup e restauração

- O manifesto identifica instalação, versão do produto, schema, origem e conteúdo incluído.
- Uma restauração ocorre em ambiente temporário, valida integridade e só depois substitui estado.
- Restauração não reativa sessão ou segredo automaticamente; isso segue D-10.
- Licença expirada, falha de rede ou erro de update não pode apagar o backup ou o estado local.
- Exportação mostra ao usuário categorias e campos antes da criação do artefato.

## Índices e desempenho

Índices devem servir consultas observadas (telefone normalizado, consentimento por finalidade,
agenda de campanha, correlação de mensagem e versão do snapshot). Nenhum índice ou retenção de
dados financeiros é definido sem caracterização e confirmação de D-09.

## Pontos bloqueados

- D-01 define a chave de isolamento entre loja(s) e instalação.
- D-03 define origem, frequência e escopo do snapshot Consumer.
- D-07 define prazos, exclusão, exportação e retenção de auditoria.
- D-09 define campos, moeda, timezone e invariantes da cobrança.
- D-10 define o que entra em backup e como segredos são recuperados ou revogados.

## Próximo uso

Após as decisões, transformar compartimentos em schema, revisar limites de transação, criar migrations
de fundação e testes de restauração. Até lá, este documento permanece um mapa de revisão.
