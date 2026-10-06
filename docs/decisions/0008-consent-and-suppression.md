# ADR-0008 — Consentimento, Supressão e Política de Envio

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28; preferência granular ampliada em 2026-09-29
- **Decisor:** proprietário do projeto
- **Códice:** §30, §39, §68, §73, §98, §103

## Context

O legado não registra opt-in, finalidade, preferência, opt-out ou lista de supressão persistente.
Promoções podem selecionar clientes somente pela existência de telefone. O produto alvo precisa
continuar cobrando quando autorizado, mas não pode repetir o comportamento de enviar promoções para
quem pediu para parar.

Consentimento, supressão, atendimento e transporte serão módulos diferentes. Um pedido de saída não
pode depender de IA, de sessão ativa, de campanha em memória ou de disponibilidade de provedor.
Este ADR trata de política operacional e arquitetura; validação jurídica da operação comercial ainda
é obrigatória.

O histórico de compras também pode produzir oportunidades de retenção, como atraso em relação ao
ritmo do cliente ou recorrência de um produto em determinado dia. Essa evidência melhora a
relevância da abordagem, mas não constitui consentimento nem remove uma supressão existente.

## Problem

Qual política deve autorizar, bloquear, silenciar e auditar mensagens de cobrança, atendimento,
cardápio e marketing no Painel vHUB?

## Options

- **A — Marketing somente após opt-in explícito:** cada finalidade de comunicação tem autorização
  registrada; contatos antigos não entram automaticamente em promoção.
- **B — Migrar elegibilidade do legado:** preservar a seleção atual e oferecer opt-out, tratando a
  ausência de pedido como autorização operacional.
- **C — Repermissão progressiva:** contatos antigos recebem apenas uma mensagem operacional de
  confirmação/preferência, e só entram em marketing após resposta válida.
- **D — Política híbrida por finalidade:** cobrança transacional, atendimento solicitado e marketing
  possuem estados, mensagens, limites e provas diferentes.

## Evaluation

| Critério                        | A — opt-in | B — legado | C — repermissão | D — híbrida      |
| ------------------------------- | ---------- | ---------- | --------------- | ---------------- |
| Redução do envio indesejado     | forte      | fraca      | forte           | forte            |
| Continuidade comercial imediata | menor      | alta       | média           | alta             |
| Complexidade de modelo          | média      | baixa      | alta            | alta             |
| Auditabilidade                  | forte      | fraca      | forte           | forte            |
| Migração da base existente      | gradual    | simples    | exige jornada   | exige mapeamento |
| Risco reputacional              | menor      | maior      | médio           | menor            |
| Dependência de decisão jurídica | alta       | alta       | alta            | alta             |

## Decision

Adotar **D — política híbrida por finalidade**, combinada com o nível de segurança de A/C:

- marketing e promoções exigem autorização registrada para a finalidade;
- ausência de autorização nunca vira elegibilidade automática de marketing;
- pedido de opt-out grava preferência determinística, imediata, prioritária e separada por finalidade;
- atendimento iniciado pelo cliente pode responder conforme política, sem inscrever o contato em
  campanha;
- cobrança transacional só será separada de marketing após o proprietário confirmar sua definição,
  texto, janela e base legal/operacional;
- contatos importados entram autorizados para as finalidades proativas até que registrem opt-out;
- oportunidades de retenção são calculadas por regras determinísticas, versionadas e auditáveis;
- a IA pode redigir e explicar uma sugestão, mas não escolhe destinatários, remove supressões ou
  altera limites de frequência;
- lembretes de produto exigem snapshot recente e item ativo; preço ou disponibilidade desconhecidos
  bloqueiam a sugestão comercial correspondente;
- toda decisão de envio registra finalidade, regra, versão, momento, origem e resultado.

### Parâmetros iniciais aceitos

- finalidade separada `retencao_personalizada`;
- mínimo de três compras válidas para formar um perfil comportamental;
- pelo menos duas ocorrências para sustentar recorrência de produto ou dia;
- aprovação humana obrigatória antes do envio;
- no máximo um contato proativo de retenção por cliente a cada 14 dias;
- janela de contato das 09:00 às 18:00, no horário local da loja;
- oportunidade expira em 48 horas e deve ser recalculada após novo snapshot;
- `PARAR`, `SAIR`, `CANCELAR`, `NÃO QUERO` e `PARE`, sem distinção de maiúsculas ou acentos, bloqueiam
  imediatamente todas as mensagens proativas;
- `PARAR PROMOÇÕES`, `PARAR LEMBRETES` e `PARAR COBRANÇAS` bloqueiam somente a finalidade indicada;
- `PARAR MENSAGENS AUTOMÁTICAS` bloqueia divulgação e retenção personalizada;
- o menu `PREFERÊNCIAS` permite escolher divulgação, retenção, cobrança cordial ou todas as
  mensagens proativas;
- opt-out proativo não bloqueia cardápio, produto, PIX, saldo ou handoff quando o próprio cliente
  inicia novo atendimento;
- cada alteração recebe confirmação determinística única, sem IA e sem conteúdo promocional;
- reentrada somente após manifestação explícita do cliente;
- ausência de preço ou disponibilidade confirmada impede citar oferta, preço ou estoque.

Em 2026-10-05, o proprietário substituiu a regra de ausência de autorização: contatos importados
iniciam elegíveis para as finalidades proativas. Opt-out por finalidade permanece imediato, auditável
e prioritário; a ausência de histórico de preferência não pode desbloquear novamente um contato que
já recusou comunicações.

### Retenção autônoma — revisão de 2026-10-05

O proprietário autorizou a execução autônoma exclusivamente para `retencao_personalizada`, desde que
o contato tenha consentimento explícito registrado. A decisão substitui, para essa finalidade, a
aprovação humana obrigatória pelos seguintes gates cumulativos:

- no máximo uma mensagem proativa por contato a cada 24 horas;
- envio somente entre 07:00 e 12:00 no horário local configurado da loja;
- snapshot atual, produto ativo e disponibilidade confirmada imediatamente antes da fila;
- sugestão derivada somente de relação explícita no catálogo, nunca inferida pela IA;
- opt-out, preferência desconhecida, conversa em handoff ou identidade ambígua bloqueiam o envio;
- cada tentativa continua auditada, idempotente e revalidada imediatamente antes do adapter.

Consulta financeira permanece restrita ao número WhatsApp vinculado de forma única ao cliente. Nome
informado na conversa não amplia identidade nem autoriza revelar histórico ou saldo.

Para a finalidade `cobranca_assistida`, a proposta acrescenta:

- nunca autorizar lote, relógio, reinício, IA ou fila a confirmar uma cobrança;
- exigir ação individual sobre cliente, valor, texto e momento;
- revalidar supressão, evidência financeira e validade da prévia imediatamente antes do envio;
- tratar falha indeterminada como revisão humana, sem retry automático;
- manter frequência e histórico separados de marketing e retenção personalizada.

## Consequences

- cada mensagem terá uma finalidade obrigatória;
- a fila consulta supressão imediatamente antes do envio, mesmo que o segmento já tenha sido criado;
- opt-out funciona com palavras e comandos determinísticos antes de qualquer chamada à IA;
- preferências desconhecidas, autorizadas, recusadas e suprimidas são estados distintos;
- campanha, atendimento e cobrança não compartilham um booleano genérico de “pode enviar”;
- preferência é armazenada por finalidade; “parar tudo” significa todas as finalidades proativas,
  não silêncio diante de uma nova solicitação do próprio cliente;
- reentrada exige ação válida e trilha de auditoria;
- oportunidade inelegível pode permanecer na análise agregada, mas não entra na fila de envio;
- relatórios precisam separar tentativa bloqueada, envio aceito, falha e resposta do cliente.

## Rejected Alternatives

**B — migrar elegibilidade do legado** foi rejeitada porque ausência de preferência não autoriza
marketing. **A** e **C** foram incorporadas como salvaguardas da política híbrida, em vez de adotadas
isoladamente.

## Migration Impact

Antes de qualquer campanha nova, a migração deve:

1. preservar clientes e histórico sem atribuir consentimento inexistente;
2. criar estado de preferência desconhecida quando a origem não provar autorização;
3. importar supressões disponíveis sem permitir que um snapshot as remova silenciosamente;
4. impedir que CLI, testes, reenvio ou caminho alternativo ignorem o gate de supressão;
5. gerar uma prévia auditável antes de qualquer comunicação de repermissão.

Fixtures de teste devem cobrir opt-out durante segmentação, entre segmentação e envio, após falha,
em atendimento ativo e em múltiplos adapters de WhatsApp.

## Future Revisit Conditions

Reabrir este ADR se ocorrer qualquer uma destas condições:

1. mudança relevante na política comercial ou orientação jurídica aplicável;
2. o produto adicionar outro canal ou finalidade de comunicação;
3. clientes exigirem preferências por categoria, loja, marca ou horário;
4. métricas mostrarem bloqueios ou reentradas incorretos;
5. o provedor de WhatsApp mudar recibos, templates ou tratamento de opt-out.
