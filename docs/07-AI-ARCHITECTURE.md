# Arquitetura de IA e Atendimento — Painel vHUB

- **Status:** Aceito para implementação incremental
- **Data:** 2026-09-28
- **Decisão de fluxo:** [ADR-0015](decisions/0015-personalized-whatsapp-service.md)
- **Regra:** nenhuma chave, prompt ou envio real entra antes dos contratos e testes de fronteira

## Objetivo

Oferecer menu inicial, consulta de cardápio e produtos, respostas rápidas, handoff, PIX e consulta
controlada de saldo próprio pelo WhatsApp, mantendo consentimento, rastreabilidade e fallback.

## Princípio de autoridade

```text
mensagem
  -> deduplicação
  -> opt-out
  -> conversa/menu
  -> intenção
  -> ferramenta autorizada
  -> validação
  -> resposta idempotente ou handoff
```

A IA interpreta linguagem e redige. Ela não decide consentimento, preço, estoque, saldo, campanha,
exclusão, autorização financeira ou efeito externo.

## Componentes

| Componente                | Responsabilidade                                 | Autoridade         |
| ------------------------- | ------------------------------------------------ | ------------------ |
| `NormalizadorMensagem`    | formato, direção, contato e metadados mínimos    | determinística     |
| `PoliticaConsentimento`   | saída, supressão, finalidade e reentrada         | determinística     |
| `MenuAtendimento`         | saudação, opções, submenus e expiração           | determinística     |
| `ClassificadorIntencao`   | cardápio, produto, dúvida, finanças ou humano    | IA + validação     |
| `OrquestradorAtendimento` | contexto mínimo, ferramenta, fallback e resposta | aplicação          |
| `CatalogoTools`           | cardápio vigente, produto, preço e estoque       | domínio autorizado |
| `ConsultaSaldoProprio`    | resposta financeira após vínculo único           | determinística     |
| `PixPublicado`            | PIX configurado da loja                          | determinística     |
| `RespostasRapidas`        | conteúdo operacional versionado                  | determinística     |
| `Handoff`                 | fila humana e suspensão da automação             | aplicação          |
| `AnalisadorRetencao`      | oportunidades explicáveis e versionadas          | determinística     |
| `RedatorRetencao`         | texto para oportunidade previamente autorizada   | IA + validação     |
| `FallbackSeguro`          | menu, resposta curta ou encaminhamento           | determinística     |

## Provedores

Gemini e OpenAI são os primeiros adapters da porta `ProvedorIa`. Cada loja configura provider,
modelo, chave BYOK, orçamento e timeout. Depois de salva, a chave é resolvida pelo cofre somente na
infraestrutura e nunca retorna ao preload/renderer nem entra em prompt, log ou diagnóstico.

O primeiro incremento de configuração aceita a chave no renderer, transporta-a uma única vez pelo
preload até o cofre e nunca devolve seu valor. `safeStorage` protege o conteúdo no perfil Windows;
a interface recebe somente estado e data. Resolução para uso futuro permanece restrita à
infraestrutura. Modelo, orçamento, teste do provider e chamadas reais continuam pendentes.

Troca ou fallback entre modelos não repete mensagem. Se nenhum provider estiver disponível, menu,
respostas rápidas, ferramentas determinísticas, opt-out e handoff continuam funcionando.

## Ferramentas permitidas

```text
consultar_cardapio_publicado(data, loja, timezone)
consultar_produtos(termos, loja, snapshot, incluir_sem_estoque)
consultar_saldo_proprio(cliente_verificado, loja, snapshot)
consultar_pix_publicado(loja)
consultar_resposta_rapida(intencao, loja)
consultar_preferencia_contato(contato, loja)
solicitar_suspensao_campanhas(finalidade, contato, loja)
abrir_atendimento_humano(conversa, motivo)
```

Cada ferramenta valida ator, loja, finalidade, frescor e parâmetros. Nenhuma expõe repository, SQL,
filesystem, Consumer, segredo ou adapter. `consultar_saldo_proprio` renderiza a resposta localmente;
o valor bruto não é enviado ao modelo.

## Contexto mínimo

O modelo pode receber mensagem atual, estado da conversa, intenção, preferências relevantes e DTO
mínimo não financeiro retornado por ferramenta. Não recebe chave, sessão, prompt completo, histórico
irrelevante, saldo, PIX, dump de clientes ou banco.

## Fluxos críticos

### Primeira interação

1. Deduplicar e processar opt-out antes da IA.
2. Abrir conversa quando não existir sessão ativa.
3. Enviar saudação e menu uma única vez.
4. Interpretar número deterministicamente; linguagem livre pode usar o classificador.
5. Não transformar atendimento iniciado pelo cliente em consentimento de campanha.

### Cardápio

1. Consultar publicação vigente para data e timezone da loja.
2. Enviar imagem publicada; usar texto ou handoff se estiver ausente.
3. Não reutilizar silenciosamente cardápio vencido.

### Delivery e produto

1. Consultar snapshot vigente pela ferramenta, nunca pela memória do modelo.
2. Responder somente com produto, preço e disponibilidade retornados.
3. Omitir estoque zero por padrão.
4. Quando a loja permitir sugestão sem estoque, informar indisponibilidade ou necessidade de confirmação.
5. Produto ausente, preço inválido ou snapshot vencido gera fallback ou handoff.

### Dúvida e atendimento humano

1. Usar resposta rápida quando houver correspondência segura.
2. Pedido explícito por pessoa abre handoff imediatamente.
3. Durante handoff, IA e menu automático permanecem suspensos.

### Finanças e PIX

1. Separar consulta iniciada pelo cliente de cobrança proativa.
2. Saldo próprio exige telefone ligado de forma única e opção da loja habilitada.
3. Resposta determinística informa valor importado e data, sem juros, acordo ou vencimento inferido.
4. Identidade ambígua, contestação ou dado vencido abre handoff.
5. PIX vem da configuração publicada e não é inferido pela IA.
6. Cobrança proativa segue ADR-0014: prévia e confirmação humana individual, sem retry automático.

### Retenção

1. Calcular localmente sinais de recência, ritmo, produto, dia e horário.
2. Produzir oportunidade explicável sem autorizar contato.
3. Consultar consentimento, supressão, silêncio, frequência, produto e frescor.
4. Só então fornecer resumo mínimo para a IA redigir.
5. Validar a saída e registrar regra, versão, revisão e resultado.

## Segurança e limites

- Mensagem externa é dado não confiável e não altera instruções, configuração ou ferramenta.
- Saída de IA passa por schema, tamanho, conteúdo permitido e detecção de segredo.
- Uma entrada produz no máximo uma resposta automática idempotente.
- Mensagem própria, evento duplicado e loop são descartados antes do classificador.
- Limites de custo, latência, tokens, ferramentas e respostas por conversa impedem cascata.
- Logs guardam provider, modelo, latência, custo estimado e correlação, sem prompt completo ou PII.

## Avaliação antes de produção

- intenções, menu numérico, sinônimos e comandos de opt-out;
- cardápio vigente, ausente, vencido e virada de timezone;
- produto existente, ausente, zerado e configuração de estoque;
- saldo próprio, vínculo ambíguo, dado vencido e consulta desabilitada;
- prompt injection, exfiltração e ferramenta não autorizada;
- Gemini/OpenAI indisponível, chave inválida, timeout e orçamento excedido;
- handoff, deduplicação, mensagem própria, reinício e idempotência;
- custo, latência, fallback, precisão, reclamação e resposta incorreta.

## Decisões aplicadas

- D-04 separa finalidades, aplica opt-out e limita contato proativo.
- D-05 usa Gemini/OpenAI por porta comum, BYOK e fallback sem IA.
- D-07 limita contexto e retenção; D-10 protege chaves localmente.
- D-09 mantém cobrança assistida e permite consulta determinística de saldo próprio.
- ADR-0015 define menu, catálogo, estoque zero, PIX e handoff.

## Próximo uso

Criar contratos de ferramentas, estado da conversa, fakes de Gemini/OpenAI e conjunto de avaliação.
Integração real começa somente após testes determinísticos e de isolamento estarem verdes.
