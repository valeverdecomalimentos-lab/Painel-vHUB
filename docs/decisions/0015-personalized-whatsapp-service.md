# ADR-0015 — Atendimento personalizado iniciado pelo cliente

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28
- **Decisor:** proprietário do projeto
- **Códice:** §17, §20, §30, §39, §68, §73, §98 e §103

## Contexto

O produto precisa atender clientes no mesmo canal web do legado. Quando o cliente inicia uma
conversa, a loja apresenta opções rápidas, responde perguntas sobre cardápio e produtos, permite
falar com uma pessoa e oferece serviços configurados como PIX e consulta de saldo em aberto.

Gemini e OpenAI são os primeiros provedores externos. Cada loja informa a própria chave. A ausência
de IA não pode impedir menu, cardápio, PIX, opt-out ou handoff humano.

## Problema

Como oferecer atendimento rápido e personalizado sem permitir que IA invente estoque, revele dados
financeiros de outra pessoa ou controle diretamente o WhatsApp e o banco?

## Decisão

Adotar atendimento híbrido, com navegação determinística e IA governada para linguagem livre.

Na primeira mensagem de uma conversa sem sessão ativa, o sistema responde com saudação configurável:

```text
Olá! Como podemos ajudar?
1 - Cardápio do dia
2 - Delivery e produtos
3 - Tirar dúvidas ou falar com atendente
4 - Outros: finanças, PIX e mais opções
```

Uma conversa permanece ativa até encerramento ou 12 horas de inatividade, parâmetro configurável.
Durante a conversa ativa, o menu não é repetido em toda mensagem; `menu`, `início`, `oi` ou comando
equivalente pode reapresentá-lo.

## Opções

### 1 — Cardápio do dia

Envia a imagem publicada para a data e timezone da loja. Se não houver imagem válida, usa descrição
textual publicada ou encaminha para atendente. Nunca reutiliza silenciosamente cardápio vencido.

### 2 — Delivery e produtos

Aceita número do menu ou pergunta livre. A IA classifica a intenção e usa ferramenta determinística
de catálogo/estoque. A resposta cita somente produto, preço e disponibilidade retornados pela fonte.

A loja configura `oferecerProdutoSemEstoque`, desabilitado por padrão. Quando habilitado, produto
zerado pode aparecer como sugestão, mas a resposta informa que está indisponível no momento ou exige
confirmação da loja; nunca afirma disponibilidade inexistente.

### 3 — Dúvidas ou atendente

Oferece respostas rápidas versionadas e a opção de atendimento humano. Pedido explícito por pessoa
abre handoff imediatamente. Durante o handoff, a IA não responde até o operador encerrar ou devolver
a conversa ao automático.

### 4 — Outros

Abre submenu configurável:

```text
1 - Consultar saldo em aberto
2 - Consultar as últimas 10 compras
3 - Preferências de mensagens
4 - Voltar ao menu principal
5 - Falar com atendente
```

Consulta financeira exige que o telefone do WhatsApp esteja ligado de forma única a um cliente ativo
da loja e que `permitirConsultaSaldoCliente` esteja habilitado. O valor vem da evidência Consumer
vigente e é apresentado como informação importada, com data de atualização. Não calcula juros,
vencimento, desconto ou acordo. Identidade ambígua, dado vencido ou contestação abre handoff.

A confirmação do proprietário em 2026-10-03 limita ainda mais a consulta: a busca usa exclusivamente
o número normalizado da conversa atual; nunca procura outro cliente por nome, texto ou número
informado na mensagem. As últimas dez compras podem mostrar somente produto, quantidade e valor, após
o mesmo vínculo único e com dados importados vigentes.

O endereço `@lid` do WhatsApp permite responder ao atendimento no chat original, mas não comprova
telefone nem vínculo Consumer. Sem telefone verificado, o sistema oferece menu/cardápio e handoff,
mas não agenda consulta financeira nem infere o telefone a partir dos dígitos do LID.

PIX usa somente configuração publicada da loja. Chave ausente ou inválida bloqueia a resposta e
encaminha para uma pessoa.

## Autoridade da IA

O [ADR-0016](0016-validade-consumer-e-pedidos-assistidos.md) registra o complemento de
2026-10-10 sobre validade do backup, detalhamento de compras, publicação diária e confirmação humana
para pedidos. Não autoriza checkout nem divulgação financeira por IA.

- Gemini e OpenAI implementam a porta comum `ProvedorIa` com chave BYOK protegida localmente.
- A IA classifica intenção e redige respostas; não acessa banco, filesystem, sessão ou adapter.
- Ferramentas retornam dados mínimos, validados e pertencentes à loja ativa.
- Saldo e PIX usam respostas determinísticas; a IA não recebe o valor financeiro bruto.
- Saída passa por schema, tamanho máximo, disponibilidade e política de conteúdo.
- Timeout, limite ou chave inválida aciona menu, resposta rápida ou handoff, sem interromper o canal.

## Controles

1. Opt-out é processado antes de menu ou IA.
2. Uma mensagem recebida gera no máximo uma resposta automática.
3. Cada ferramenta valida loja, cliente, frescor e autorização.
4. Resposta nunca oferece produto inexistente; estoque zero segue a configuração explícita.
5. Handoff suspende automação até transição humana auditada.
6. Loops, mensagens do próprio número e eventos duplicados são descartados por correlação.
7. Limites por conversa, cliente e instalação evitam custo ou resposta em cascata.
8. Conteúdo financeiro não entra em log, prompt completo ou diagnóstico.

O contrato do domínio torna o gate explícito: a decisão de conversa aceita somente uma entrada
marcada como avaliada para opt-out, direção e idempotência. Essa marca não substitui a transação
durável; o caso de uso ainda deve reservar a correlação antes de produzir a outbox.

## Consequências

- Menu e funções essenciais continuam disponíveis sem IA.
- Gemini e OpenAI podem evoluir independentemente do atendimento e do WhatsApp.
- A loja controla textos, cardápio, PIX, estoque zero, consulta financeira e handoff.
- Atendimento de entrada não autoriza campanha ou cobrança proativa.
- O MVP precisa caracterizar eventos de entrada do adapter web, ausentes no legado operacional.

## Alternativas rejeitadas

**IA livre com acesso ao banco** foi rejeitada por permitir vazamento e respostas não verificáveis.
**Menu exclusivamente numérico** foi rejeitado por limitar perguntas naturais. **IA obrigatória** foi
rejeitada porque chave, rede, saldo ou orçamento não podem parar o atendimento básico.

## Impacto na migração

O legado fornece sessão, QR e envio, mas não atendimento de entrada comprovado. O novo fluxo entra
em modo sombra, registra mensagens sintéticas e só responde no número real após testes de deduplicação,
loop, handoff, opt-out, ferramenta, fallback e isolamento entre lojas.

Complemento de 2026-10-16: o
[ADR-0031](0031-cadastro-ativo-mais-recente-no-financeiro.md) refina somente a unicidade financeira:
excluídos são ignorados; duplicados ativos usam criação DATAINSERT mais recente comprovada e única.
Ausência, invalidade ou empate mantém bloqueio. Demais gates e usos de identidade permanecem.

## Condições para reabrir

1. novo provedor de IA ou canal exigir capacidade incompatível;
2. consulta financeira precisar de autenticação adicional;
3. a loja habilitar pedido, pagamento ou checkout pelo chat;
4. métricas mostrarem respostas duplicadas, incorretas ou handoff perdido.
