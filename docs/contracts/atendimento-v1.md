# Contratos de atendimento v1

- **Status:** implementado para testes e adapters reais
- **Código proprietário:** `src/contracts/canal-mensageria.ts` e `persistencia-atendimento.ts`
- **Caso de uso:** `src/application/atendimento/receber-mensagem-atendimento.ts`

## Entrada do canal

O adapter transforma eventos do WhatsApp Web no schema `EventoMensagemRecebida` versão 1. O schema
aceita texto ou mídia ainda não processada, rejeita campos desconhecidos e não inclui sessão, QR,
cookie, chave de IA ou conteúdo do banco Consumer.

```text
evento bruto do adapter
  -> validarEventoMensagemRecebida
  -> reserva atômica da correlação
  -> opt-out e supressão
  -> estado da conversa
  -> menu ou processamento pendente
  -> outbox na mesma transação
```

O adapter real não chama o domínio diretamente. Ele valida o payload e entrega somente o evento
normalizado ao `RecebedorMensagemAtendimento`.

## Garantias da persistência

A implementação de `PersistenciaAtendimento` precisa oferecer uma transação local com:

1. índice único por correlação e loja;
2. reserva atômica antes de qualquer resposta;
3. supressão, conversa, fila de processamento e outbox no mesmo commit;
4. rollback integral quando a operação falhar;
5. chave única de idempotência para cada mensagem de saída;
6. recuperação de reserva interrompida sem produzir outra resposta;
7. nenhuma retomada automática de resultado de envio indeterminado.

`classificar_intencao` e `aguardar_ferramenta` são filas internas duráveis. Não representam envio e
não autorizam o adapter a responder sozinho.

## Saída do canal

`MensagemSaidaAtendimento` suporta texto e referência a arquivo de imagem. O conteúdo é produzido
por caso de uso autorizado e gravado na outbox antes de `CanalMensageria.enviar`. O adapter recebe
uma chave idempotente, mas não decide finalidade, consentimento, retry ou destinatário.

## Dados sintéticos

Não existe fake de produção nem seed com cliente, produto, saldo, PIX ou chave. Identificadores como
`loja-teste` e `contato-teste` existem apenas nos arquivos `*.test.ts` e nunca são carregados pelo
aplicativo empacotado.

## Gate para adapters reais

- persistência transacional implementada e testada contra concorrência;
- migration com índices únicos de correlação e idempotência;
- caracterização de entrada, mensagem própria e mídia no `whatsapp-web.js` legado;
- recuperação após encerramento entre reserva, outbox e envio;
- logs sem PII, texto integral, sessão ou credencial;
- Gemini/OpenAI e Consumer acessíveis apenas por portas próprias, nunca pelo adapter do canal.
