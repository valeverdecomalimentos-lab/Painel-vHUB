# ADR-0033 — Quentinha, entrega/retirada e troco

- **Status:** aceito
- **Data:** 2026-10-17
- **Decisor:** proprietário, nesta sessão
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0019, 0022 e 0032

## Contexto e problema

O proprietário esclareceu que o restaurante recebe pedidos de quentinhas para entrega ou retirada.
Existe um único tamanho; executivo, refeição e consumo no local não devem integrar esse roteiro.
Reservas são atendidas por pessoa. A distinção operacional de pagamento é dinheiro, para levar
troco, ou maquininha, que acompanha entregas e aceita cartões e PIX.

## Opções e avaliação

| Critério               | Roteiro anterior completo | Quentinha com preferência de troco        | Preencher escolhas ausentes  |
| ---------------------- | ------------------------- | ----------------------------------------- | ---------------------------- |
| Custo                  | muitas perguntas          | mudança incremental                       | retrabalho operacional       |
| Risco                  | abandono                  | preferência explícita                     | entrega/pagamento presumidos |
| Complexidade           | vários formatos           | tamanho único, duas modalidades           | heurísticas ocultas          |
| Performance            | mais mensagens            | quantidade direta e escolhas agrupadas    | dependência de inferência    |
| Segurança              | conservadora              | evidência literal e revisão humana        | insuficiente                 |
| Manutenibilidade       | genérica                  | política por publicação e pedido          | regras implícitas            |
| Migração               | nenhuma                   | campos opcionais sem reescrever histórico | muda dados anteriores        |
| Compatibilidade futura | formatos legados          | tamanho futuro exige decisão/catálogo     | adivinha tamanhos            |

## Decisão

Publicação admite `somenteQuentinhas`, habilitado por padrão para novos pedidos de restaurante,
configurável no editor por loja/publicação. O pedido guarda a política vigente na criação; pedidos
anteriores conservam seu roteiro e dados, inclusive EX/RF e consumo local. Não converter histórico.
No novo roteiro, selecionar um prato registra QT, sem inferir quantidade. Perguntar somente quantas
quentinhas e seguir aos acompanhamentos. Não oferecer tamanho ainda inexistente. Solicitação de
EX/RF, reserva ou consumo no local exige pessoa, sem converter silenciosamente para quentinha.

Oferecer entrega e retirada. Distinguir retirada no local de consumo no local. No pagamento,
oferecer dinheiro ou cartão/PIX na maquininha; aceitar a preferência explícita PIX/débito/crédito
sem repetir a pergunta. Nunca concluir dinheiro ou maquininha pela falta de resposta.
Dinheiro pergunta se precisa de troco e, se necessário, para qual valor. Guardar apenas declaração
do cliente, não calcular troco, preço, recebimento ou dívida. Negação/incerteza não escolhe forma de
pagamento. Informação de troco permanece local, fora do contexto da IA.

A equipe continua podendo liberar e imprimir incompletos pelo ADR-0032; faltantes de troco também
aparecem como pendência. IA e parser local obedecem à política e não podem reintroduzir formatos
ou consumo local no novo roteiro. O tamanho único é regra publicada, não inferência da IA.

## Consequências e alternativas rejeitadas

Reduz perguntas sem depender da IA. Rejeitado trocar pagamentos existentes por dinheiro ou
maquininha e converter EX/RF antigos: perde informação histórica. Rejeitado supor ausência de
troco ou inventar tamanho. Não criar reserva automática, cálculo de dinheiro ou envio/impressão
automáticos. A caixa do editor permite outras lojas conservarem o roteiro completo.

## Migração e reavaliação

Campos opcionais nos JSONs existentes. Publicação ausente não habilita pedido de restaurante;
hortifruti conserva o roteiro próprio. Sem alteração do Consumer, credenciais, dados financeiros
importados ou pedidos salvos. Reavaliar quando houver múltiplos tamanhos, política de preço,
troco calculado ou reserva automática. Antes de usar versão antiga após gravar novos campos,
ensaiar compatibilidade; ela não reconhece a etapa de troco nem o pagamento maquininha.
