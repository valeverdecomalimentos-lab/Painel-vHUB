# ADR-0030 — Consulta financeira própria e origem do backup manual

- **Status:** Aceito
- **Data:** 2026-10-16
- **Decisores:** proprietário, ao autorizar saldo devedor e últimas dez compras pelo WhatsApp
- **Códice:** §18, §20, §30, §45, §57, §65–§73, §98

## Context

A consulta própria já existe e a instalação observada está habilitada. Backups com nomes como
`BkpManual.fbconsumer` não oferecem timestamp no nome; a projeção observada tinha origem desconhecida.
O acompanhamento atual verifica metadados do Drive, sem escuta do Firebird de produção nem importação
automática. Backup diário informado pelo proprietário não altera sozinho o snapshot importado.

O cabeçalho nativo contém a data de início da cópia, independente do nome e do upload.
Referências primárias: [atributos do formato](https://github.com/FirebirdSQL/firebird/blob/v4.0.6/src/burp/burp.h)
e [leitura/gravação do cabeçalho](https://github.com/FirebirdSQL/firebird/blob/v4.0.6/src/burp/mvol.cpp).
Saldo positivo como débito está caracterizado no legado somente leitura (`core/consumer-store.js`,
`currentDebtCents = Math.max(0, rawBalance)`) e no ADR-0014.

## Problem

Como permitir a consulta autorizada com backups manuais sem confundir download recente com saldo atualizado?

## Options

1. Exigir nome com timestamp operacional, mantendo backups manuais bloqueados.
2. Ler a data nativa do backup validado, conservando os gates de identidade e validade.
3. Acrescentar declaração manual da data, com confirmação humana e auditoria por checksum.

## Evaluation

| Critério               | Nome com timestamp    | Cabeçalho nativo (escolhida)           | Declaração manual                     |
| ---------------------- | --------------------- | -------------------------------------- | ------------------------------------- |
| Custo                  | baixo                 | baixo, sem dependência nova            | formulário e auditoria adicionais     |
| Risco                  | renomeação incorreta  | parser e fuso exigem validação         | erro humano pode renovar origem       |
| Complexidade           | mínima                | leitura limitada e atributos estritos  | aprovação/revogação por cópia         |
| Performance            | só metadados          | até 512 bytes locais, além do hash     | interação por cópia                   |
| Segurança              | preserva bloqueio     | evidência no arquivo, contexto mínimo  | confiança adicional no operador       |
| Manutenibilidade       | convenção operacional | testes do formato Firebird             | contrato e trilha próprios            |
| Migração               | novos nomes           | sem regravar projeções fechadas        | persistência por checksum             |
| Compatibilidade futura | depende de nome       | formatos desconhecidos falham fechados | independe do formato, depende da loja |

## Decision

Registrar a autorização reativa do proprietário dentro dos limites de Atendimento personalizado.
Saldo positivo recebe o rótulo de saldo em aberto; zero/negativo conservam sinal e descrição neutra.
Não somar compras para calcular dívida. O telefone atual verificado da conversa precisa corresponder
a um único cliente ativo da loja; nome, número digitado e cache administrativo não autorizam acesso.

Na preparação e abertura da cópia local validada por SHA-256, interpretar somente o registro inicial
`rec_burp`: atributos com comprimento, sem duplicatas, terminador, formato 10/11, volume inicial e
calendário/dia da semana válidos. Usar `att_backup_date`, nunca datas encontradas nos dados do banco.
Cabeçalho suportado tem prioridade sobre nome/metadados salvos. Sem data nativa aceita, preservar a
convenção de nome existente; não usar `modifiedTime`, conexão ou download.

O formato não guarda fuso. Usar a mesma convenção operacional de São Paulo (-03:00) dos nomes
existentes, somente desde 2020. Outra origem/fuso exige contrato explícito. Validade de 48 horas,
identidade e geração do canal continuam sob os gates existentes, inclusive antes do envio.

Complemento do proprietário no mesmo dia: resumo das compras numerado de 1 a 10, somente ticket e
data. Selecionar a posição abre os itens e valores históricos daquela compra. Guardar correspondência
durável por conversa e validar cliente, snapshot, ordem, validade, sessão e geração novamente.
MENU/expiração/nova navegação/intervenção invalidam seleção; detalhe válido mantém a mesma lista.
Se a base mudar, pedir nova lista. Número sem contexto não aciona financeiro. Preservar o comando
anterior `DETALHES ticket`; não adicionar total ao resumo nem recalcular valores históricos.

## Consequences

Complemento posterior de 2026-10-16:
[ADR-0031](0031-cadastro-ativo-mais-recente-no-financeiro.md) permite resolver telefone compartilhado
entre ativos por DATAINSERT mais recente comprovado e único, após ignorar excluídos. Essa exceção
substitui somente o bloqueio incondicional de duplicados; não permite nome, código ou união de contas.

Backups manuais novos carregam origem sem renomeação nem contexto financeiro para IA. A loja precisa
baixar e importar o backup vigente. Metadados remotos não permitem ler o cabeçalho; o monitor orienta
verificar o arquivo, sem afirmar atualização em tempo real.

Há custo de manutenção do parser e dependência do relógio/fuso da origem. Formatos não suportados
continuam sem autorização por essa via. A data de criação não comprova reconciliação contábil,
identidade do titular ou integridade de todos os registros.

## Rejected Alternatives

- Renomear toda cópia: não aproveita evidência presente e adiciona erro operacional.
- Declaração manual: desnecessária com origem nativa disponível; não implementada.
- Renovar origem por upload, download, conexão ou repetição do checksum: não comprova frescor.
- Liberar por nome, número digitado ou compartilhado: permite acesso a dados alheios.
- Resolver posição numa lista recalculada: pode abrir ticket diferente daquele apresentado.

## Migration Impact

Sem alterar IPC, schemas existentes, credenciais, campanhas ou base Consumer de produção.
Campos opcionais internos e tabela aditiva `listas_compras_atendimento` preservam compatibilidade.
A tabela guarda apenas IDs, validade e sessão opaca, vinculada à interação/geração da conversa, sem
itens, valores ou telefone adicional. Exclusão da conversa remove a lista; salvar sem contexto a
elimina. Conversa, evento, lista e outbox compartilham commit/rollback. Não exportar a lista à IA.
Snapshots fechados e manifestos existentes ficam intactos. Abrir a cópia pode recuperar a data
nativa, mas reimportar o mesmo checksum continua idempotente e não preenche a projeção antiga.
Um novo backup importado grava a origem. Não enviar testes a clientes neste incremento.

## Future Revisit Conditions

- primeira instalação com origem em outro fuso ou horário de verão;
- primeiro backup fora de 10/11 ou dividido em volumes;
- divergência entre data nativa e geração real;
- leitura do Firebird de produção; a importação automática na abertura foi decidida no ADR-0034;
- divergência entre saldo Consumer exibido e valor reconciliado pela loja.
