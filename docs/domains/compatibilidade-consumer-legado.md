# Compatibilidade Consumer com o legado

- **Dono:** migração da fonte Consumer
- **Evidência:** implementação observada em `Bot-cobrancas`, somente leitura
- **Regra:** esta matriz mede comportamento caracterizado, não autoriza dados reais fora do fluxo local

## Escopo observado

O legado seleciona backup em pasta do Google Drive, valida arquivo, restaura o Firebird em área
isolada e extrai doze grupos: contatos, categorias, produtos, detalhes de produto, origens de pedido,
pedidos, itens, pagamentos, formas de pagamento, conta-corrente, entregas e tipos de entrega.

## Matriz de substituição

| Capacidade do legado                                 | vHUB atual   | Critério para equivalência                                                                                                     |
| ---------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Link por loja para pasta ou arquivo do Drive         | implementado | URL é informada pelo operador, validada e não é padrão do produto                                                              |
| Seleção determinística do backup mais recente        | implementado | extensão suportada, data operacional e falha de listagem incompleta cobertas por teste                                         |
| Download em streaming com limite e SHA-256           | implementado | arquivo vazio, HTML, redirecionamento, tamanho e timeout rejeitados                                                            |
| Cópia bruta local e deduplicação                     | implementado | staging por loja, nome por hash, manifesto atômico e repetição idempotente                                                     |
| Recuperação de download e limpeza                    | implementado | cancelamento no fechamento, limpeza de parciais e retomada de exclusões pendentes                                              |
| Retenção da cópia bruta                              | implementado | cópia mais recente e anterior por até sete dias, conforme ADR-0011                                                             |
| Restauração `gbak` isolada em somente leitura        | implementado | processo limitado, timeout, cancelamento e limpeza da cópia temporária cobertos por teste                                      |
| Extração dos doze grupos Consumer                    | validada     | `isql` isolado aprova o schema antes da leitura; as 12 contagens do snapshot autorizado coincidiram com o legado em 2026-10-05 |
| Projeção e reconciliação para SQLite                 | implementado | transação dos 12 grupos, checksum idempotente, snapshot fechado imutável e rollback preservam o último snapshot válido         |
| Sincronização agendada de 30 minutos                 | pendente     | configuração por loja, exclusão concorrente, auditoria e recuperação                                                           |
| Dados Consumer no dashboard, campanhas e atendimento | pendente     | projeção canônica consistente e informação de frescor visível                                                                  |

## Conclusão operacional

O vHUB ainda não cobre 100% do legado. A fonte Google Drive já permite ao operador preparar uma
cópia bruta real e verificável sem tocar no PDV. A extração dos doze grupos foi reconciliada por
contagens agregadas contra uma cópia autorizada, sem PII em testes ou documentação. A mesma cópia foi
projetada e reconciliada em SQLite temporário em 2026-10-05; os fluxos de tela, campanha e atendimento que
a consomem permanecem pendentes. A restauração pode ser validada na tela Fonte Consumer após preparar um
snapshot; ela usa somente uma cópia temporária e não altera o Consumer.

Leitura ao vivo do Firebird não integra esta matriz: continua bloqueada pelo ADR-0007 até haver
usuário somente leitura, janela, driver, concorrência, limites e rollback aprovados.
