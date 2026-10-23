# Campanhas operacionais

- **Status:** campanhas promocionais manuais implementadas; piloto comercial pendente
- **Fonte de comportamento:** `Bot-cobrancas/dashboard/js/telas/campanha-wizard.js`, somente leitura
- **Decisões aplicáveis:** [ADR-0008](../decisions/0008-consent-and-suppression.md) e [ADR-0014](../decisions/0014-assisted-collections.md); implementação no [ADR-0040](../decisions/0040-perfis-comportamentais-e-campanhas-manuais.md)

## Fluxo que deve ser preservado

O assistente de promoção do legado possui cinco etapas: objetivo, mensagem, destinatários, teste e
confirmação. A nova implementação deve preservar a revisão humana e a possibilidade de incluir ou
desmarcar cada destinatário antes do teste e da confirmação final.

```text
objetivo -> mensagem -> revisão individual -> teste validado -> confirmação -> outbox
```

Uma alteração no conteúdo, imagem, intervalo, destinatário de teste ou conjunto de destinatários invalida
o teste. A confirmação deve apresentar quantidade, intervalo e conteúdo efetivo. O executor recebe
somente a seleção confirmada e processa uma intenção por vez, com pausa, cancelamento, auditoria e
resultado persistido.

## Regras de migração

| ID        | Regra                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `CAM-001` | A seleção começa em clientes reais elegíveis do snapshot Consumer vigente; não há dados fictícios na tela de produção.                     |
| `CAM-002` | O operador pode marcar ou desmarcar individualmente todo destinatário antes da etapa de teste.                                             |
| `CAM-003` | Divulgação segue revisão de 05/10 do ADR-0008: importados começam disponíveis; recusa/supressão prevalece. Retenção mantém gates próprios. |
| `CAM-004` | Toda campanha requer prévia com dados reais mínimos, teste manual do conteúdo e confirmação final explícita.                               |
| `CAM-005` | Alterar mensagem, mídia, placeholders, intervalo, destinatário de teste ou seleção invalida o teste e exige novo teste.                    |
| `CAM-006` | A confirmação mostra somente a seleção vigente, a finalidade, o conteúdo validado, intervalo, operador e momento.                          |
| `CAM-007` | Pausar, cancelar, reiniciar ou reconectar não envia nem retoma itens sem outbox durável e reconciliação.                                   |
| `CAM-008` | Resultado incerto não provoca reenvio automático.                                                                                          |
| `CAM-009` | Cobrança não usa este fluxo coletivo: segue lembrete e confirmação individual do ADR-0014.                                                 |
| `CAM-010` | Relatório separa bloqueado por preferência, não iniciado, aceito pelo adapter, falha e indeterminado.                                      |
| `CAM-011` | A autorização de teste do legado vence em uma hora; a nova outbox deve registrar e validar prazo explícito.                                |
| `CAM-012` | Iniciar uma campanha consome a autorização de teste; ela não pode liberar um segundo início.                                               |
| `CAM-013` | O operador calibra o intervalo entre envios de 0,1 a 120 segundos; valores fora da faixa impedem criar a campanha.                         |

## Operação implementada

O proprietário revisou a preferência inicial em 05/10: contatos importados começam disponíveis
para divulgação sem sobrescrever recusas existentes. O limiar financeiro do legado não participa
desta campanha. Cobrança permanece unitária; placeholders financeiros não são aceitos. O fluxo usa
somente nome, primeiro nome e nome da loja; a opção de saída é anexada deterministicamente.

Campanhas oferece texto/imagem, busca, seleção individual ou de todos os disponíveis, prévia,
teste manual e confirmação do lote. Exibe operador e momento, duração mínima estimada e resultados
por cliente. O teste e toda a execução valem por uma hora. Mudança de origem ou vencimento exige
nova prévia/teste; consulte pendentes e aceitos antes de preparar outra seleção.

`campanhas.sqlite` persiste revisões, reservas, hashes, aprovação e auditoria. Pausar/cancelar corta
novas chamadas; uma chamada já iniciada pode concluir. Reinício pausa a campanha; reserva interrompida
vira indeterminada e nunca é reenviada automaticamente. A consulta operacional sem limite é separada
das trinta campanhas exibidas. Os prazos de conteúdo/auditoria seguem ADR-0011: 180/365 dias.

O último gate confere snapshot, sessão, prazo, identidade, bloqueios PN/LID e mensagem do cliente
ainda não processada. LID com recusa ou entrada sem telefone identificado bloqueia conservadoramente
o conjunto. O teste respeita bloqueios por telefone, inclusive fora do Consumer. Recusas são
conservadas antes do descarte por fila cheia. Alias necessário à supressão permanece.

Retenção autônoma tem outbox e regras próprias e não é habilitada por esta tela. Campanhas funcionam
sem IA e não iniciam envios ao abrir o aplicativo. Testes sintéticos e E2E local não substituem o
teste concreto no WhatsApp e a conferência do lote pelo operador.
