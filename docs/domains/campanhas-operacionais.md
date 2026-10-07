# Campanhas operacionais

- **Status:** caracterizadas do legado; implementação real pendente
- **Fonte de comportamento:** `Bot-cobrancas/dashboard/js/telas/campanha-wizard.js`, somente leitura
- **Decisões aplicáveis:** [ADR-0008](../decisions/0008-consent-and-suppression.md) e [ADR-0014](../decisions/0014-assisted-collections.md)

## Fluxo que deve ser preservado

O assistente de promoção do legado possui cinco etapas: objetivo, mensagem, destinatários, teste e
confirmação. A nova implementação deve preservar a revisão humana e a possibilidade de incluir ou
desmarcar cada destinatário antes do teste e da confirmação final.

```text
objetivo -> mensagem -> revisão individual -> teste validado -> confirmação -> outbox
```

Uma alteração no conteúdo, imagem, PIX, destinatário de teste ou conjunto de destinatários invalida
o teste. A confirmação deve apresentar quantidade, intervalo e conteúdo efetivo. O executor recebe
somente a seleção confirmada e processa uma intenção por vez, com pausa, cancelamento, auditoria e
resultado persistido.

## Regras de migração

| ID        | Regra                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `CAM-001` | A seleção começa em clientes reais elegíveis do snapshot Consumer vigente; não há dados fictícios na tela de produção.    |
| `CAM-002` | O operador pode marcar ou desmarcar individualmente todo destinatário antes da etapa de teste.                            |
| `CAM-003` | Promoção e retenção só incluem finalidade autorizada e nunca contato com preferência desconhecida, recusada ou suprimida. |
| `CAM-004` | Toda campanha requer prévia com dados reais mínimos, teste manual do conteúdo e confirmação final explícita.              |
| `CAM-005` | Alterar mensagem, mídia, placeholders, PIX, destinatário de teste ou seleção invalida o teste e exige novo teste.         |
| `CAM-006` | A confirmação mostra somente a seleção vigente, a finalidade, o conteúdo validado, intervalo, operador e momento.         |
| `CAM-007` | Pausar, cancelar, reiniciar ou reconectar não envia nem retoma itens sem outbox durável e reconciliação.                  |
| `CAM-008` | Resultado incerto não provoca reenvio automático.                                                                         |
| `CAM-009` | Cobrança não usa este fluxo coletivo: segue lembrete e confirmação individual do ADR-0014.                                |
| `CAM-010` | Relatório separa bloqueado por preferência, não iniciado, aceito pelo adapter, falha e indeterminado.                     |
| `CAM-011` | A autorização de teste do legado vence em uma hora; a nova outbox deve registrar e validar prazo explícito.               |
| `CAM-012` | Iniciar uma campanha consome a autorização de teste; ela não pode liberar um segundo início.                              |
| `CAM-013` | O operador calibra o intervalo entre envios de 0,1 a 120 segundos; valores fora da faixa impedem criar a campanha.        |

## Diferenças deliberadas em relação ao legado

O filtro legado de promoção por "telefone existente" não migra como autorização de contato. O limiar
fixo de R$ 50 para cobrança também não migra. A nova tela terá o mesmo controle individual, teste e
confirmação, mas cobrança permanece um fluxo unitário assistido, sem seleção coletiva ou disparo em
lote.

## Dependências para habilitar

1. snapshot Consumer importado e verificável, com clientes e telefones normalizados;
2. persistência de preferências por finalidade e histórico de supressão;
3. SQLite, migrations, outbox, idempotência, pausa, cancelamento e recuperação. A outbox de retenção
   já é separada da de atendimento, persiste checksum do snapshot, impõe 24 horas por contato e marca
   envio interrompido como indeterminado; ainda falta conectá-la ao orquestrador de campanhas;
4. prévia segura de placeholders, mídia e configuração PIX publicada;
5. teste manual vinculado ao hash do conteúdo e confirmação final auditável;
6. executor que revalida preferência, frescor do snapshot e estado do WhatsApp imediatamente antes de cada item.

Até essas dependências existirem, a seção Campanhas não pode enviar nem simular uma lista de clientes.
