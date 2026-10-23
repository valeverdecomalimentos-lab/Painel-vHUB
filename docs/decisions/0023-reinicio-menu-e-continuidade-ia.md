# ADR-0023 — MENU do cliente e continuidade após espera

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-12
- **Decisor:** proprietário; autorizou MENU durante qualquer atendimento e confirmou uma mensagem
  após cinco minutos, seguida de respostas reativas, pausando quando o atendente assume
- **Códice:** §17–§20, §30, §38–§43, §57–§59, §65–§73, §85–§89, §98

## Contexto e decisão

As pausas persistidas impediam MENU e novas mensagens de clientes antigos. O marco local de
retomada também era comparado ao relógio remoto do WhatsApp. Reabrir o aplicativo não corrigia
esses estados. O proprietário autorizou substituir a espera infinita, não excluir dados.

MENU explícito reinicia o contexto daquele contato após deduplicação, opt-out e supressão.
Cancela somente rascunho não confirmado, conservando sua revisão. Pedidos confirmados/aprovados,
histórico, identidade e preferências permanecem. Reinício invalida ferramentas/IA e pendentes
reativas anteriores por geração persistida; não libera outros clientes nem habilita campanhas.

Uma espera humana sem operador assumido pode receber uma única ajuda contextual após cinco
minutos. Depois, IA habilitada responde às novas entradas dentro das ferramentas e dados permitidos.
**Assumir atendimento** cancela essa ajuda e pausa o bot; MENU continua disponível ao cliente.
Atendimento feito diretamente no celular, sem assumir no painel, não é detectado automaticamente.

## Alternativas

| Critério     | Pausa infinita                    | Reinício global/apagar pedidos | IA livre/periódica                   | MENU próprio e ajuda única                |
| ------------ | --------------------------------- | ------------------------------ | ------------------------------------ | ----------------------------------------- |
| Custo        | baixo; demanda operador           | baixo; retrabalho por perda    | chamadas repetidas                   | tetos diários compartilhados              |
| Risco        | abandono do cliente               | perda e interferência          | fatos inventados/repetição           | estado/geração reconferidos               |
| Complexidade | baixa                             | comando amplo perigoso         | scheduler/prompts/ferramentas livres | ciclos/esperas/CAS locais                 |
| Performance  | nenhuma continuidade              | invalidação ampla              | depende de rede a cada lembrete      | um contato/pulso; timeout e janela curtos |
| Segurança    | preserva dados, mas bloqueia MENU | mistura autoridade/dados       | contexto excessivo                   | mínimo sanitizado, ferramentas segregadas |
| Manutenção   | pausas manuais indefinidas        | restauração difícil            | prompt controla regras               | contrato estruturado/testes duráveis      |
| Migração     | nenhuma                           | destrutiva                     | memória histórica nova               | tabelas/campos aditivos                   |
| Evolução     | limitada                          | sem isolamento                 | efeitos além da autorização          | portas comuns para Gemini/OpenAI/local    |

Pausa infinita é substituída neste escopo; reinício global e IA livre/periódica são rejeitados.
MENU próprio e ajuda única são aceitos, com confirmação humana e observação operacional.

## Limites e recuperação

Horário remoto continua como evidência; marca local e sequência de chegada precedem a fila/IA.
Última interação das etapas usa a mesma base local, evitando reinício por relógio remoto deslocado.
Eventos legados sem essa marca usam bloqueio conservador. MENU não zera idempotência, cotas nem
retenção. Geração, estado, publicação, pausa, sessão e validade são reconferidos antes de aplicar
e enviar; intervenção concorrente invalida resposta preparada. Envio já iniciado não pode ser
desfeito no aparelho; resultado incerto nunca é repetido automaticamente.

IA não recebe banco Consumer, financeiro, telefone/endereço, notas médicas ou conversa integral.
Recebe contexto mínimo sanitizado e oferta publicada; saída estruturada escolhe respostas e
sugestões verificadas, sem autoridade comercial. Preço/estoque/financeiro/restrição exigem suas
ferramentas/pessoa. Indisponibilidade ou limite usa orientação determinística, não silêncio.

Não disparar esperas antigas acumuladas após reinício/reconexão. Estado e consumo da ajuda são
duráveis; supressão e opt-out de anúncios são respeitados em sugestões. Migração é aditiva, sem
reescrita de pedidos, financeiro, credenciais ou sessões. Novos campos aceitam registros anteriores.

A ajuda usa janela de um minuto após os cinco minutos e uma reserva por pulso. Assumir e
aprovação/edição de pedido invalidam a geração. Respostas de ferramentas não são substituídas.
Sequenciador/ciclo só expiram sem eventos/saídas operacionais referenciados. Auditoria mínima
segue prazo existente; MENU não apaga histórico nem abre outro rascunho sobre pedido confirmado.

Contrato compartilhado validado com a orientação oficial de
[saída estruturada OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses):
campos obrigatórios, ausência representada por null e objeto fechado. Gemini/local usam contrato
equivalente validado também no retorno, sem chamada externa nos testes.

Donos: [Atendimento personalizado](../domains/atendimento-personalizado.md),
[Pedidos assistidos](../domains/pedidos-assistidos.md) e
[Persistência](../domains/persistencia-atendimento.md). Este complemento substitui a exigência
exclusiva de retomada pelo operador nos ADRs 0015, 0017 e 0020 somente para MENU e espera autorizada.
Reavaliar antes de periodicidade, operadores múltiplos ou atendimento livre sem ferramentas.
