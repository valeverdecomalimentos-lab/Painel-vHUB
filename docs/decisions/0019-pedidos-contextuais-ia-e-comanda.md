# ADR-0019 — Pedido contextual persistido, IA limitada e comanda revisada

- **Status:** Aceito
- **Data:** 2026-10-11
- **Decisor:** proprietário, que pediu corrigir a seleção numérica e preservar observações até a cozinha
- **Códice:** §18, §30, §40, §43, §50, §57–§59, §65–§73, §98

## Problema

O número 1 voltava ao cardápio, inclusive após a cliente tentar selecionar o prato. Não havia
rascunho de pedido que contextualizasse os números nem acumulasse escolhas e observações. O
proprietário pediu IA mais presente e resumo limpo para impressão, mantendo a finalização humana
aceita no ADR-0016. A publicação por slots do ADR-0018 fornece a oferta, não preço ou estoque.

## Opções e avaliação

| Critério     | Menu sem rascunho             | Rascunho e IA extratora validada            | IA conversacional com produção automática  |
| ------------ | ----------------------------- | ------------------------------------------- | ------------------------------------------ |
| Custo        | baixo                         | chamadas BYOK limitadas e fluxo local       | alto e variável                            |
| Risco        | repetição e perda de escolhas | validação por etapa e revisão humana        | escolhas inventadas e confirmação indevida |
| Complexidade | baixa                         | moderada; reusa SQLite/outbox e impressão   | alta; novas ferramentas e autoridade       |
| Performance  | rápida, incompleta            | rede fora da transação; timeout limitado    | depende de várias ferramentas externas     |
| Segurança    | não produz pedido             | contexto mínimo, schema e opções publicadas | PII e ações comerciais expostas            |
| Manutenção   | classificação global acoplada | domínio puro e provider por porta           | comportamento dependente do modelo         |
| Migração     | nenhuma, sem solução          | tabelas e canais aditivos                   | contratos e efeitos incompatíveis          |
| Evolução     | fraca                         | revisão versionada e snapshot dos pratos    | exige governança ainda não implementada    |

## Decisão

Priorizar rascunho contextual antes de interpretar números como navegação global. A opção de
cardápio inicia montagem quando há pratos vigentes; a opção de delivery inicia com lista numerada.
Quantidade, formato, guarnição, salada, observações, itens adicionais, modalidade e endereço são
coletados por etapas. Sem guarnição incluída, essa pergunta é pulada. Não renovar a data do cardápio.

Evento, revisão do pedido, conversa e resposta usam a mesma transação e a outbox existente.
Duplicatas não respondem duas vezes; revisão stale é recusada. A versão do prato é preservada, e
mudança/expiração da publicação exige pessoa. MENU/retomada encerram o rascunho não confirmado sem
apagar seu registro. Pedido já confirmado pelo cliente permanece em revisão até ação da loja.

IA opcional Gemini/OpenAI por HTTP, BYOK do cofre existente, modelo explícito e contexto de loja
editável. Recebe catálogo público, etapa, escolhas mínimas do item e mensagem somente se todo o
vocabulário for compreendido pela allowlist. Não recebe identificação, endereço, notas anteriores,
financeiro, histórico Consumer ou conversa integral. Palavras desconhecidas não são removidas para
uma interpretação parcial: provocam fallback local. Restrições alimentares são anotadas localmente
e escaladas; não há promessa de adequação do preparo. O contexto configurado não deve conter PII ou segredos.

Saída estruturada extrai campos com trechos literais de evidência. Domínio confere opções publicadas,
quantidade, negação, duplicação e ambiguidade. IA não confirma pedido, divulga financeiro, aciona
ferramenta ou impressora. Resumo e respostas são determinísticos, preservando a anotação original.
Provedor indisponível, schema inválido, teto ou timeout mantêm perguntas por etapas.

Limites são editáveis e validados. Reserva persistida conta tentativas por pedido e por dia da
instalação, inclusive o teste sintético explícito. Não há retry de chamada. Reserva reconfere
retomada, opt-out, estado e revisão antes da rede; a resposta reconfere revisão antes de aplicar.
Logs só registram classificação operacional, sem chave, corpo, resposta bruta ou erro externo.

Complemento explícito do proprietário: usar Gemini agora e permitir IA local futuramente. O mesmo
adapter aceita servidor local compatível com Chat Completions/JSON Schema, sem chave. Endpoint
somente HTTP literal loopback IPv4/IPv6 ou localhost normalizado para 127.0.0.1; sem rede LAN,
credencial na URL, query, caminho alternativo ou redirect. Não muda de local para nuvem em falha.
Modelo local pode usar nome/tag; variantes identificadas como cloud são recusadas. O operador deve
usar modelo baixado e servidor sem encaminhamento externo: loopback não prova execução offline
de um serviço configurado para delegar. Não instalar servidor/modelo nem ler credenciais novas.

CONFIRMAR significa concordância com escolhas, não liberação de cozinha. A aba Pedidos e cozinha
exige conferência humana de preço, disponibilidade, formato e entrega antes de aprovar. Aprovação
é versionada e auditada. Somente pedido aprovado e revisão corrente permitem impressão manual do
HTML escapado, com identidade da loja. A trava de impressão é compartilhada com o cardápio;
cancelamento/falha/timeout não reimprimem. Spooler aceito não comprova papel impresso.

## Catálogo de modelos e diagnóstico — complemento 2026-10-11

O proprietário relatou falha do Gemini e pediu opções de modelos válidos. A causa observada foi
chave colocada no campo modelo. Adotar consulta explícita a `models.list`, com a chave do cofre
somente em header, origem Google fixa, redirect recusado, paginação/bytes/tempo limitados e sem
retry. Mostrar somente modelos de texto com geração; catálogo não comprova acesso ou cota.
Escolha, salvamento, teste sintético e habilitação continuam decisões explícitas do operador.

Rejeitar lista fixa que envelheça, seleção/fallback automáticos e exposição de erros brutos.
Validador Gemini exige identificador `gemini-…`; leitura de configuração antiga incompatível
oculta modelo e desabilita IA em memória, sem migração destrutiva ou alteração automática do cofre.
O operador corrige por salvamento normal. Teste usa configuração salva e fica bloqueado durante
edição. Diagnóstico aditivo preserva o booleano anterior e usa códigos/mensagens fixos validados
no IPC. Não altera política de credenciais, autoridade comercial ou limites persistidos.

Usar pensamento mínimo conforme a série Gemini, sem aumentar teto de saída ou executar ferramentas;
descartar partes internas de pensamento. Timeout, cota, autenticação, modelo ausente, bloqueio e
saída incompleta/inválida mantêm fallback por etapas, sem segunda chamada automática.

O ensaio controlado confirmou um modelo/chave reais, não todas as opções ou o atendimento completo.
Evidência e instruções operacionais pertencem a [Pedidos assistidos](../domains/pedidos-assistidos.md).
Contratos consultados: [models.list](https://ai.google.dev/api/models),
[diagnóstico Gemini](https://ai.google.dev/gemini-api/docs/troubleshooting) e
[pensamento por série](https://ai.google.dev/gemini-api/docs/generate-content/thinking).

## Persistência, retenção e migração

Tabelas aditivas: pedidos, auditoria de revisão, configuração e reservas de IA. Nenhuma credencial
é copiada para essas tabelas. Rascunho usa a janela de contexto de 30 dias do ADR-0011; os demais
estados contêm conteúdo operacional de mensagem e usam seu prazo configurável de 180 dias.
Reservas mínimas de IA usam 30 dias, sem prompts; auditoria segue prazo operacional documentado.
Não se altera Consumer, preferência, backup ou sessão. Versões anteriores não conhecem os novos
estados: reabrir somente a compilação atual após o incremento, sem assumir downgrade seguro.

## Limites e alternativas rejeitadas

- Rejeitado delegar preço/estoque/confirmação ou impressão automática ao modelo.
- Rejeitado guardar e enviar conversa integral para contextualização; o rascunho estruturado basta.
- Até 8 itens e 50 unidades por item; observação por item 240 e geral/endereço 400/240 caracteres.
  Excesso exige atendente. Resumo que ultrapasse 4096 caracteres permanece íntegro na tela, com handoff.
- Produtos por kg, sabores, bebidas e preços ainda precisam de estrutura própria; extras ficam
  nas observações, sem orçamento ou checkout Consumer. Edição humana dos campos de refeição após
  confirmação foi complementada no [ADR-0020](0020-identificacao-e-gestao-humana-pedidos.md).
- Não há comanda ESC/POS direta nem prova física da Bematech. Driver/papel e APIs reais exigem piloto.
- Testes sintéticos de providers provam contratos e fallback, não disponibilidade da conta real.

Reavaliar ao introduzir catálogo precificado, orçamento monetário,
pagamento, fila automática de impressão, conversa de IA geral ou redução dos gates de aprovação.

Donos: [Pedidos assistidos](../domains/pedidos-assistidos.md) e
[Persistência do atendimento](../domains/persistencia-atendimento.md).
Contratos oficiais consultados: [Responses/saída estruturada](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses)
e [Gemini generateContent](https://ai.google.dev/api/generate-content).
Compatibilidade local baseada nos contratos oficiais de [Ollama](https://docs.ollama.com/api/openai-compatibility)
e [LM Studio/Structured Output](https://lmstudio.ai/docs/developer/openai-compat/structured-output).
