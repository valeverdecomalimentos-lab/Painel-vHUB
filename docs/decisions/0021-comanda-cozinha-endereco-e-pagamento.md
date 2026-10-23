# ADR-0021 — Comanda de cozinha, endereço cadastrado e forma de pagamento

- **Status:** Aceito
- **Data:** 2026-10-12
- **Decisor:** proprietário, após aprovar impressão física e solicitar ajustes na comanda
- **Códice:** §18, §30, §40, §43, §57–§59, §65–§73, §98

## Decisão

Comanda aprovada usa layout compacto próprio: logo/cabeçalho menores, nome e WhatsApp verificado,
sem IDs técnicos, campos separados e observações em caixa de atenção monocromática. A prévia em
Pedidos e cozinha usa o mesmo documento da impressão, sem imprimir. Cardápio diário continua
sendo outro documento; a interface esclarece essa distinção. Conteúdo é escapado, sem scripts,
recursos remotos ou HTML arbitrário. Diálogo e conferência humana continuam obrigatórios.

Complemento de 2026-10-15: o [ADR-0029](0029-impressora-salva-por-loja.md) permite dispensar somente
o diálogo de escolha quando a loja salva uma impressora. Clique manual, aprovação/conferência e
recusa conservadora permanecem obrigatórios; não há impressão na chegada do pedido.

Novos pedidos coletam PIX, débito, crédito ou dinheiro antes da confirmação. É somente preferência,
não comprovante, cobrança, baixa ou aprovação financeira. O campo é aditivo: pedidos/históricos
anteriores sem informação continuam legíveis e mostram ausência explícita. Edição humana pode
registrar/corrigir a escolha, exige motivo/conferência e invalida a aprovação anterior.

Importar os campos de endereço CONTATOS já usados pelo extrator legado, sem escrever no Consumer.
Reimportação do mesmo checksum complementa somente campos ausentes de maneira atômica; não
renova data do backup nem sobrescreve dados previamente confirmados. Telefone atual verificado
pelo canal e correspondência única por loja são obrigatórios; não pesquisar endereço por nome,
LID ou cache de identidade. Usar somente backup com data verificável de até 48 horas. Ausência,
ambiguidade, erro, vencimento, troca de loja/sessão ou revisão exige perguntar o endereço.

Preparar consulta local fora da transação de atendimento; conferir pedido/revisão antes de aplicar.
Endereço cadastrado aparece no resumo para conferência, com correção pelo atendente. Mudança da
origem antes da confirmação exige conferir o novo resumo; falha exige informar endereço novamente. Não enviar
endereço à IA ou a logs; manter retenção do pedido. Resposta com endereço exige sessão do canal
e validade da origem na outbox; avisos genéricos sem endereço não herdam uma origem vencida.
Limite de resposta é aplicado depois da atualização do endereço; resumo longo preserva todos os
dados e exige humano, sem truncamento ou rollback silencioso. Falha da consulta registra código
fixo sanitizado, diferente de ausência esperada. Não criar conexão Firebase nem novas credenciais.

## Alternativas

| Critério     | Texto corrido atual                | Estrutura compacta + consulta mínima       | Checkout e pagamento automáticos   |
| ------------ | ---------------------------------- | ------------------------------------------ | ---------------------------------- |
| Custo        | baixo                              | local, sem API adicional                   | nova integração financeira         |
| Risco        | cozinha não identifica observações | atenção explícita e conferência            | efeitos comerciais não autorizados |
| Complexidade | baixa                              | moderada, reusa pedido/SQLite/impressão    | alta                               |
| Performance  | simples                            | consulta só ao escolher entrega            | depende de serviços externos       |
| Segurança    | IDs e dados misturados             | telefone único, validade e sessão          | exige nova autorização             |
| Manutenção   | resumo visual acoplado ao texto    | campos estruturados, prévia idêntica       | integrações adicionais             |
| Migração     | nenhuma                            | campos e complementos aditivos             | contratos novos                    |
| Evolução     | limitada                           | forma de pagamento separada de recebimento | fora deste escopo                  |

Donos: [Pedidos assistidos](../domains/pedidos-assistidos.md),
[Fonte Consumer](../domains/fonte-consumer.md) e
[Persistência do atendimento](../domains/persistencia-atendimento.md).
Impressão física da versão anterior foi aprovada pelo proprietário; o novo layout requer conferência
no papel. Não operar versões anteriores sobre rascunhos na nova etapa pagamento.
