# ADR-0035 — Continuação configurável após a confirmação do pedido

Complemento de 2026-10-20: o [ADR-0036](0036-previa-recebida-producao-e-operacao-compacta.md)
antecipa essa continuação para a prévia recebida automaticamente, sem confirmação numérica extra.

- **Status:** aceito
- **Data:** 2026-10-19
- **Decisor:** proprietário, nesta sessão
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0019, 0026 e 0033

## Contexto

Depois de o cliente confirmar o resumo, o atendimento já informa que a equipe conferirá escolhas,
valor e preparo. O proprietário precisa acrescentar uma oferta diária, como bebida, ou outro recado
relacionado ao pedido, sem transformar essa oferta em item confirmado.

## Opções avaliadas

| Critério                | Continuação após CONFIRMAR | Disparo separado posterior   | Orientação exclusiva para IA     |
| ----------------------- | -------------------------- | ---------------------------- | -------------------------------- |
| Contexto para o cliente | mesmo pedido confirmado    | pode chegar fora do contexto | depende de IA estar disponível   |
| Controle da loja        | texto diário direto        | exige fila e nova política   | resultado variável               |
| Risco operacional       | mantém revisão humana      | cria nova saída ao cliente   | pode interpretar a oferta errado |
| Operação sem IA         | funciona                   | funciona                     | não funciona                     |

## Decisão

Cada publicação diária pode guardar uma continuação opcional de até 800 caracteres. No restaurante,
o vHUB anexa esse texto à resposta existente somente quando o cliente envia **CONFIRMAR** e o pedido
entra em revisão humana. A mensagem preserva o aviso de conferência de preço e disponibilidade.

O campo serve para texto destinado ao cliente, por exemplo: “Também temos suco natural e refrigerante.
Quer acrescentar algum?”. A orientação interna da IA permanece em **Configurações → Inteligência
artificial** e nunca é enviada como texto direto.

## Consequências e alternativas rejeitadas

A oferta é uma continuação reativa na conversa iniciada pelo cliente; não há disparo posterior,
campanha, reenvio, impressão, preparo ou inclusão automática de item. Uma resposta do cliente à
oferta continua sujeita à conferência humana de preço e disponibilidade.

Foi rejeitado substituir a confirmação padrão, pois ela informa que a equipe ainda confere o pedido.
Também foi rejeitado deixar a IA compor ou decidir a oferta, para o atendimento continuar funcionando
sem provedor e manter o texto sob controle da loja.

## Migração e reavaliação

O campo é opcional. Publicações já salvas conservam a confirmação atual até receberem um texto. A
configuração diária antiga permanece compatível. Reavaliar antes de converter a oferta em catálogo,
preço, campanha ou mensagem enviada depois da interação do cliente.
