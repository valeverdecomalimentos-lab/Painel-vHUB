# ADR-0018 — Identidade persistida, cardápio por slots e impressão manual

- **Status:** Aceito
- **Data:** 2026-10-11
- **Decisor:** proprietário, que pediu organização visual, logo/contatos e pratos com opções editáveis
- **Códice:** §18, §30, §43, §50, §57–§59, §65–§73, §98

## Contexto e problema

O shell tinha aparência apenas local e a página Cardápio abria ferramentas Consumer. A publicação
diária já continha imagem, legenda e regras livres, mas não possuía campos por prato. O proprietário
quer identidade da loja reutilizável na impressão, acompanhamentos fixos, guarnição opcional e
salada incluída com alternativas editáveis a cada dia. A confirmação humana de pedidos permanece.

Como organizar essas configurações e tornar a oferta explícita sem confundir publicação com
estoque Consumer, carrinho confirmado ou atendimento de IA já implementado?

## Opções e avaliação

| Critério               | Texto livre e configuração local     | Perfil SQLite e slots na publicação               | Catálogo separado com carrinho e impressão automática |
| ---------------------- | ------------------------------------ | ------------------------------------------------- | ----------------------------------------------------- |
| Custo                  | baixo                                | moderado                                          | alto                                                  |
| Risco                  | opções ambíguas e perda ao reiniciar | limites explícitos, publicação por data           | confirmação implícita e múltiplas fontes              |
| Complexidade           | baixa                                | moderada, contratos e transação existentes        | alta, pedidos e estoque próprios                      |
| Performance            | leve                                 | consulta local e até 20 slots                     | sincronização e múltiplas projeções                   |
| Segurança              | sem impressão controlada             | IPC fechado, arquivo local e impressão manual     | efeitos automáticos adicionais                        |
| Manutenibilidade       | regras dependem de texto informal    | domínio puro e um editor reutilizado              | mais estados e regras ainda indefinidos               |
| Migração               | não resolve persistência             | campos e tabelas aditivos, payload antigo aceito  | novo catálogo e contratos incompatíveis               |
| Compatibilidade futura | fraca para ferramentas de IA         | slots tipados reutilizáveis em próxima ferramenta | acoplamento prematuro com pedidos                     |

## Decisão

Perfil persistido por loja no SQLite operacional, compartilhando sua fila de transações. Nome da
loja e nome do menu são sincronizados atomicamente; salvar perfil não habilita o atendimento.
Logos são arquivos locais opacos isolados por loja, escolhidos por diálogo nativo e limitados a
PNG/JPEG/WebP de até 4 MB. Não há caminho arbitrário fornecido pelo renderer nem alteração do ícone vHUB.

Configurações são agrupadas em Perfil, Aparência, IA e Consumer/backup. Cardápio ganha editor diário
próprio; o editor anterior em Atendimento continua acessível e usa o mesmo contrato e persistência.
Rascunhos não alteram a identidade salva antes da confirmação de gravação.

Cada slot tem ID, nome, publicação, acompanhamentos fixos, indicador de guarnição e suas opções,
e opções de salada. Salada sempre incluída; guarnição só é oferecida quando marcada. Até 20 slots e
10 alternativas por grupo; somente os publicados entram na resposta e na impressão. Pratos e
regras juntos têm até 3000 caracteres. Isso não prova estoque, preço ou disponibilidade.

O bot usa os pratos publicados no cardápio e na orientação de delivery. Se não couberem na legenda
da imagem, orienta o cliente a consultar a opção 2 sem truncar escolhas. Legendas inviáveis são
recusadas antes da gravação da configuração mesclada. A validade diária de São Paulo é preservada.

Correção de 2026-10-16, após o roteiro contextual dos ADRs 0019/0022: retirar a orientação antiga
de opção 2 e o descarte de nomes no limite da legenda. Compactar para nomes ativos numerados,
contando a orientação no orçamento; se nem a lista couber, usar uma única resposta em texto com
todos os nomes. A legenda salva fica intacta. Detalhes no dono
[Pedidos assistidos](../domains/pedidos-assistidos.md#exibição-dos-pratos-ativos).

A impressão manual usa somente perfil e publicação vigente já salvos. Abre diálogo do sistema
para bobina de 80 mm ou A4, sem impressão silenciosa, HTML do renderer ou reenvio automático.
HTML escapado, CSP sem rede/scripts e janela isolada reduzem a superfície. Confirmação do spooler
não é prova de papel impresso. Não é comanda de pedido nem integração ESC/POS/Bematech concluída.

## Consequências e alternativas rejeitadas

- Rejeitado manter somente texto e estado local: não atende persistência ou identidade na impressão.
- Rejeitado criar estoque/carrinho paralelo e impressão automática: ampliaria a autoridade além do pedido.
- Auditoria guarda apenas nomes dos campos alterados, não valores de contato; retenção operacional de 365 dias.
- Imagens são limitadas por tamanho, extensão e assinatura. Decodificação completa e limite de dimensões
  ainda são dívida explícita; o E2E comprova exibição de PNG real, não validade de todos os rasters possíveis.
- Substituir/remover imagem altera referência, sem apagar arquivos. Coleta de mídias não referenciadas
  precisa de política aprovada antes de qualquer exclusão automática.
- A4/80 mm e falhas/cancelamento são testados sem papel. Equipamento, driver e largura física exigem piloto.
- Consumer, financeiro, campanhas e chamada externa de IA não ganham novas permissões.

## Migração e reavaliação

Tabelas `perfis_loja` e `auditoria_perfis_loja` são aditivas no banco de atendimento, sem regravar
Consumer, conversas, preferências ou outbox. Sem perfil, o nome vem do menu existente; caracteres
de controle antigos são normalizados somente para essa exibição derivada, sem alterar o registro original.
`pratos` é opcional na publicação; imagem/texto anteriores continuam carregando e a data não renova sozinha.
Configuração incompatível é recusada; não é reconstruída silenciosamente. A nova versão deve ser compilada
e reaberta. Não executar versão antiga depois de publicar campos novos sem ensaio de rollback.

Reavaliar ao ligar ferramentas de IA/carrinho, preços ou disponibilidade, precisar de catálogo acima
dos limites, aprovar retenção de mídias ou integrar comanda/ESC/POS. O primeiro piloto de impressão
deve validar o driver, largura e cancelamento no equipamento do operador.

Donos: [Identidade da loja](../domains/identidade-loja.md) e
[Atendimento personalizado](../domains/atendimento-personalizado.md).
