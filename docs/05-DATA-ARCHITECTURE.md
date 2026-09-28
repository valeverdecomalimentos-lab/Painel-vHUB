# Arquitetura de Dados — Painel vHUB (rascunho para revisão)

- **Status:** Aceito para implementação incremental
- **Data:** 2026-09-27
- **Pré-condição:** migrations destrutivas continuam proibidas sem ensaio e backup
- **Regra:** não criar schema, migration ou importação com base apenas neste documento

## Objetivo

Definir uma estratégia de dados local, auditável e recuperável para uma instalação vHUB, sem misturar
estado operacional, snapshots do Consumer, segredos ou artefatos de diagnóstico.

## Compartimentos de dados

| Compartimento      | Conteúdo                                                                      | Propriedades                                                          |
| ------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Estado operacional | contatos, consentimentos, catálogo, campanhas, conversas e lembretes internos | transacional, versionado e sujeito à política de retenção             |
| Snapshot Consumer  | extração, origem, checksum, qualidade e mapeamentos                           | somente leitura após fechamento; nunca representa escrita no Consumer |
| Segredos           | chaves, tokens e referências de sessão                                        | cofre separado, criptografado e redigido em logs                      |
| Auditoria          | ator, ação, correlação, versão e resultado sanitizado                         | append-only lógico; sem segredo ou PII desnecessária                  |
| Diagnóstico        | métricas, saúde de adapters e erros classificados                             | sanitizado, exportação explícita e prazo próprio                      |
| Backup             | manifesto, versão, checksum e payloads autorizados                            | restauração validada; segredos seguem D-10                            |

## Modelo de consistência

- Casos de uso que alteram consentimento, supressão, campanha ou conversa devem ser transacionais.
- Mensagens e jobs externos usam chave de idempotência e estado de tentativa.
- Snapshots são imutáveis após validação; reconciliação produz relatório antes de aplicar mudanças.
- Falha de adapter não confirma estado de envio nem altera o estado financeiro importado.
- Data/hora usa relógio injetável e timezone configurado da instalação.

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

O pipeline deve preservar origem, versão da extração, campos ausentes, contagens e checksum. O MVP
usa snapshot agendado de uma pasta do Google Drive configurada por loja. O backup válido mais recente
é importado sem invalidar o snapshot anterior em caso de falha. Uma futura leitura Firebird pode usar
o Drive como fallback. O MVP usa pasta pública e intervalo padrão de 30 minutos; autenticação e troca
automática com leitura ao vivo pertencem a expansões futuras.

## Backup e restauração

- O manifesto identifica instalação, versão do produto, schema, origem e conteúdo incluído.
- Uma restauração ocorre em ambiente temporário, valida integridade e só depois substitui estado.
- Restauração não reativa sessão ou segredo automaticamente; isso segue D-10.
- Falha de rede ou erro de update não pode apagar o backup ou o estado local.
- Exportação mostra ao usuário categorias e campos antes da criação do artefato.

## Índices e desempenho

Índices devem servir consultas observadas (telefone normalizado, consentimento por finalidade,
agenda de campanha, correlação de mensagem, conversa, produto e versão do snapshot). Dado financeiro
preserva fingerprint e origem; não cria cálculo derivado não caracterizado.

## Decisões aplicadas

- D-01 exige chave de isolamento por loja configurada e troca explícita do contexto ativo.
- D-03 define pasta pública configurável, intervalo padrão de 30 minutos e escopo do snapshot Consumer.
- D-07 define prazos, exclusão, exportação e retenção de auditoria.
- D-09 aceita saldo positivo informativo e envio cordial somente após confirmação individual.
- D-10 separa backup operacional, configuração portátil e segredo/sessão não portáteis.

## Próximo uso

Transformar compartimentos em schema, revisar limites de transação e criar migrations de fundação
com testes de restauração antes de persistir dados reais.
