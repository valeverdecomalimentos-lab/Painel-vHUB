# ADR-0039 — Pedido natural incremental e pagamento na retirada

- **Status:** aceito pelo proprietário nesta sessão
- **Data:** 2026-10-22
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0033, 0036 e 0038

## Contexto e decisão

O proprietário relatou pedido perdido após saudação com solicitação de cardápio, quantidade
informada antes do prato, recusa de vinagrete e endereço/PIX enviados fora da etapa esperada.
Pediu interpretar e padronizar pedidos completos ou fragmentados, perguntar somente os campos
ausentes e concluir retirada sem perguntar forma de pagamento. IA continua opcional.

| Critério          | Exigir sequência rígida | Acumular escolhas verificadas  | Agente livre com banco completo |
| ----------------- | ----------------------- | ------------------------------ | ------------------------------- |
| Mensagem agrupada | obriga repetição        | aproveita campos explícitos    | pode inventar escolhas          |
| Mensagem parcial  | perde contexto anterior | preserva quantidade e itens    | depende de memória externa      |
| Falha de IA       | roteiro disponível      | mesmo roteiro e parser local   | perde atendimento               |
| Dados pessoais    | locais                  | endereço processado localmente | contexto excessivo              |

Foi escolhida a acumulação validada no pedido local, com apresentação canônica de prato,
guarnição e salada. A IA propõe escolhas com evidência literal; ausência de informação não deve
ser classificada como motivo suficiente para atendimento humano. Quando o roteiro local compreende
a mensagem, uma recusa do modelo não paralisa esse caminho. Ambiguidade real, restrições alimentares,
intervenção humana, limites e revisão concorrente conservam suas proteções.

## Entrada e continuidade

- Saudação com pedido claro de cardápio envia a publicação vigente diretamente, inclusive durante
  montagem ou depois do recebimento, sem anexar essa pergunta à comanda. Números continuam sendo
  escolhas da etapa, inclusive “opção 1”. Pedir cardápio não reinicia nem altera o pedido existente.
- Pedido de restaurante reconhecido pode iniciar pela mensagem inteira, sem exigir menu/setor.
  Texto não reconhecido conserva o caminho existente de seleção do setor e pedido literal.
- Quantidade explícita antes do prato usa `quantidadePendente`, entre 1 e 50, somente sem itens.
  Persiste em reinício e é consumida quando o prato é selecionado. Não vira quantidade de outro item.
- “Sem vinagrete” registra observação e deixa salada pendente. “Sem salada” seleciona a opção
  correspondente somente quando publicada. A palavra isolada “sem” nunca comprova Sem Salada.
- Campos entendidos recebem reconhecimento curto seguido da próxima pergunta. Observação literal
  simples pode ser destacada sem repetir o pedido inteiro; substituição ou detalhe não resolvido
  conserva a mensagem completa. Não reescrever negação nem inventar aceitação pela cozinha.

## Endereço e pagamento fora da ordem

Logradouro, número/bairro e preferência de pagamento podem vir em mensagem única ou separados.
O extrator local separa endereço e preferências, mantém campos anteriores e pergunta o que falta.
Rua sem número fica em `enderecoPendente`, até 240 caracteres; pede número e bairro e aceita a
continuação com número e texto. Não interpretar um número isolado como endereço ou quantidade
fora da etapa. Endereço parcial impede concluir entrega; retirada remove essa pendência.
Resumo, cozinha, editor e comanda mostram o parcial em destaque sobre o endereço anterior; edição
humana que substitui o endereço remove a pendência. Endereço antigo inalterado mantém a pendência.

Logradouros, número em outra linha, s/n e endereço pendente ficam fora dos contextos de IA.
Cadastro verificado continua sendo conferido pelo programa. Endereço explícito completo do cliente
substitui a origem cadastrada somente no pedido, sem alterar Consumer, cadastro ou autenticação.
Não inferir modalidade pelo endereço: ainda perguntar entrega ou retirada quando não declarada.
PIX informado é preferência, nunca prova de pagamento recebido.

## Retirada

Novos pedidos QT capturam `pagamentoNaRetirada=true`. Na retirada, modalidade e itens completos
permitem receber a prévia e liberar impressão manual sem pagamento/troco obrigatório. Resumo e
comanda dizem que a forma será combinada na loja; não registrar PIX/dinheiro por inferência.
Pagamento já declarado é preservado. Entrega continua exigindo endereço, pagamento e declaração
de troco quando aplicável. Histórico sem o campo conserva sua regra anterior; hortifruti mantém
o roteiro próprio. Nenhuma migração regrava pedidos existentes.

```mermaid
flowchart TD
  Entrada[Mensagem do cliente] --> Local[Extrair escolhas e dados locais]
  Local --> Contexto[IA opcional: somente contexto mínimo permitido]
  Contexto --> Validar[Validar e acumular sem apagar escolhas]
  Validar --> Faltam{Faltam dados?}
  Faltam -->|sim| Pergunta[Reconhecer e perguntar próxima pendência]
  Pergunta --> Entrada
  Faltam -->|não| Modalidade{Modalidade}
  Modalidade -->|retirada QT nova| Previa[Receber prévia sem perguntar pagamento]
  Modalidade -->|entrega| Entrega[Endereço e pagamento necessários]
  Entrega --> Previa
  Previa --> Cozinha[Impressão manual da comanda]
```

Rejeitados inferir uma unidade ou modalidade ausente, enviar endereço ao modelo, escolher salada
pela recusa de outra, confirmar pagamento e remover pausas de atendente para tentar recuperar
automaticamente conversa já suspensa. A nova compilação não reprocessa conversas antigas nem
imprime ou envia mensagens reais durante testes. Provedor simulado não comprova precisão real.
