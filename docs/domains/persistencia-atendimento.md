# Persistência local do atendimento

- **Dono:** infraestrutura de atendimento
- **Código:** `src/infrastructure/persistencia/persistencia-atendimento-sqlite.ts`
- **Estado:** schema v2, executor unitário e retenção operacional implementados

## Propósito

O atendimento precisa sobreviver a reinício sem repetir uma resposta para o mesmo evento. A base local
SQLite persiste somente o estado operacional mínimo de conversa, preferências, eventos, processamentos
pendentes e mensagens já autorizadas para a outbox. Ela não envia mensagens, não chama IA e não lê o
Consumer.

## Garantias implementadas

| Regra                    | Implementação                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| Deduplicação             | chave primária por `loja_id + correlacao` reservada antes da resposta                          |
| Atomicidade              | evento, preferência, conversa, processamento, outbox e resultado confirmam ou revertem juntos  |
| Concorrência local       | transações `BEGIN IMMEDIATE` serializadas no processo                                          |
| Reinício                 | saída `pendente` ou `enviando` preexistente vira `indeterminada`, sem reenvio silencioso       |
| Integridade na abertura  | `quick_check`, tabelas, colunas, chaves, `NOT NULL`, defaults e índices são validados          |
| Idempotência de saída    | `idempotencia` combina loja, correlação e finalidade na outbox                                 |
| Configuração             | gravação posterior entra na mesma fila local e nunca na transação assíncrona alheia            |
| Atendimento após opt-out | preferência bloqueia proatividade futura, não a conversa iniciada pelo contato                 |
| Reserva de saída         | uma transação muda `pendente` para `enviando`; concorrentes não recebem a mesma mensagem       |
| Comprovante              | resultado e identificador externo opcional são persistidos sem alegar entrega ao destinatário  |
| Consistência             | colunas indexadas e envelope JSON devem representar a mesma loja, contato, origem e finalidade |
| Retenção                 | mensagem usa 180 dias; auditoria usa 12 meses; prazos configuráveis preservam preferências     |
| Privacidade atual        | não há coluna para QR, sessão, credencial, texto integral recebido ou prompt de IA             |

O schema rejeita abertura por versão mais nova, em vez de tentar downgrade. Uma migration futura deve
ser aditiva, possuir teste de reinício e preservar o último banco íntegro.

## Fluxo transacional

```mermaid
sequenceDiagram
  participant Canal as Evento normalizado
  participant Banco as SQLite local
  participant Outbox as Outbox pendente

  Canal->>Banco: BEGIN IMMEDIATE + reservar loja/correlação
  alt evento repetido
    Banco-->>Canal: duplicado, sem saída
  else evento novo
    Banco->>Banco: preferência + conversa + processamento
    Banco->>Outbox: mensagem idempotente, se autorizada
    Banco->>Banco: concluir evento e COMMIT
    Banco-->>Canal: resultado persistido
  end
  Outbox-->>Canal: reservar uma saída pendente
  Canal->>Outbox: enviada, falha confirmada ou indeterminada
```

## Limites e próxima fatia

O estado da conversa não é ainda memória de IA. A próxima fatia definirá, antes de conectar Gemini ou
OpenAI, um resumo local com janela máxima de 30 dias, orçamento de caracteres/tokens, limite de
consultas por conversa e contador por instalação. O conteúdo integral de mensagem, se vier a ser
persistido, usará o limite configurável de 180 dias conforme ADR-0011; eventos, processamentos e
conversas usam 12 meses. Nada pode ser copiado automaticamente para provider externo. Preferências
de supressão não expiram junto com o histórico operacional.

O executor desta fatia atende somente respostas textuais reativas do menu para a loja ativa. Não varre
a outbox, não envia campanha ou retenção, não faz retry e não executa cobrança. Consulta financeira
permanece em handoff enquanto a projeção Consumer real não existir; cobrança exige confirmação humana
individual em seu fluxo próprio.
