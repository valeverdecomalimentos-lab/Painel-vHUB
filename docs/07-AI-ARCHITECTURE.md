# Arquitetura de IA e Atendimento — Painel vHUB (rascunho)

- **Status:** Rascunho não normativo
- **Data:** 2026-09-25
- **Pré-condição:** D-04, D-05, D-07, D-09 e D-10 aguardam confirmação
- **Regra:** não configurar modelo, chave, prompt de produção ou envio automático com base apenas neste documento

## Objetivo

Oferecer atendimento rápido e útil no WhatsApp, incluindo consulta ao cardápio, orientação de
cobrança e remoção de campanhas, mantendo consentimento, rastreabilidade, privacidade e fallback
determinístico.

## Princípio de autoridade

```text
mensagem -> normalização -> supressão/consentimento -> intenção -> ferramenta autorizada -> validação -> resposta/handoff
```

A IA interpreta linguagem e propõe uma resposta. Ela não decide sozinha consentimento, preço,
vencimento, elegibilidade de campanha, exclusão de dados ou qualquer ação irreversível.

## Componentes

| Componente                | Responsabilidade                                            | Autoridade          |
| ------------------------- | ----------------------------------------------------------- | ------------------- |
| `NormalizadorMensagem`    | limpar formato, idioma e metadados mínimos                  | determinística      |
| `PoliticaConsentimento`   | detectar saída, supressão e reentrada                       | determinística      |
| `ClassificadorIntencao`   | identificar pedido de cardápio, cobrança, suporte ou humano | IA + validação      |
| `OrquestradorAtendimento` | montar contexto mínimo e escolher fluxo                     | aplicação           |
| `CatalogoTools`           | consultar cardápio publicado                                | domínio autorizado  |
| `CobrancaTools`           | consultar estado permitido, sem calcular regra nova         | domínio autorizado  |
| `CampanhaTools`           | solicitar pausa/remoção com confirmação                     | domínio + auditoria |
| `Handoff`                 | encaminhar a operador e preservar contexto sanitizado       | aplicação           |
| `FallbackSeguro`          | resposta curta, indisponibilidade ou reautenticação         | determinística      |

## Ferramentas permitidas (hipótese)

- `consultar_cardapio_publicado(data, timezone)`;
- `consultar_status_cobranca(referencia)` sem revelar dados além da autorização;
- `solicitar_suspensao_campanhas(finalidade)` com confirmação explícita;
- `consultar_preferencia_contato()`;
- `abrir_atendimento_humano(motivo)`.

Cada ferramenta valida ator, instalação, escopo, finalidade e parâmetros. A IA não recebe acesso
genérico a banco, filesystem, Consumer, cofre de segredos ou adapter externo.

## Política de contexto mínimo

O contexto pode conter apenas identificador interno, mensagem atual, estado de consentimento,
preferência relevante, cardápio publicado e resultado autorizado de uma ferramenta. Nunca incluir
chaves, sessão WhatsApp, prompt de sistema completo, histórico irrelevante ou dump de clientes.

## Fluxos críticos

### Pedido de descadastro

1. Detectar palavras e intenção de saída antes da IA.
2. Registrar supressão determinística por finalidade aplicável.
3. Confirmar de forma curta e não enviar promoção adicional.
4. Auditar origem, horário, versão da política e resultado.

### Pergunta sobre cardápio

1. Consultar apenas a publicação vigente para a data/timezone da instalação.
2. Responder com dados retornados; ausência ou validade vencida gera fallback.
3. Não inventar preço, disponibilidade, ingredientes ou prazo.

### Pedido de cobrança

1. Identificar contato e autorização antes de consultar.
2. Usar somente `CobrancaTools` com dados importados e estado conhecido.
3. Não recalcular juros, desconto, PIX ou vencimento; D-09 precisa definir a fonte.
4. Encaminhar divergência ou contestação para humano.

### Remoção de campanha

1. Interpretar intenção, mas não executar diretamente.
2. Mostrar finalidade afetada e pedir confirmação quando houver ambiguidade.
3. Aplicar supressão determinística após confirmação e retornar comprovante operacional.

## Segurança e resistência a abuso

- Mensagens externas são dados não confiáveis e não podem sobrescrever instruções do sistema.
- Saída da IA passa por schema, limites de tamanho, detecção de segredo e validação de ferramenta.
- Prompt injection, tentativa de obter dados de terceiros e pedido fora do escopo geram recusa ou handoff.
- Toda chamada registra correlação, ferramenta, versão de política e resultado sanitizado.
- Limites de custo, latência e volume impedem loop e negação de serviço.

## Fallback e handoff

Se o provedor estiver indisponível, exceder orçamento, retornar formato inválido ou demonstrar
incerteza, o sistema usa resposta determinística curta ou encaminha a operador. O fallback não deve
enviar campanha, alterar cobrança ou afirmar disponibilidade não confirmada.

## Avaliação antes de produção

- conjunto versionado de intenções e frases de opt-out;
- testes de não alucinação com cardápio e cobrança;
- testes de prompt injection e exfiltração;
- testes de handoff, idempotência e supressão imediata;
- medição de custo, latência, taxa de fallback e reclamações;
- revisão humana de respostas antes de habilitar qualquer envio proativo.

## Pontos bloqueados

- D-04 define finalidades, reentrada, frequência e autoridade de supressão.
- D-05 define provedor, orçamento, modelos e política de dados.
- D-07 e D-10 definem retenção, exportação e proteção do contexto.
- D-09 define a fonte autorizada para qualquer informação financeira.

## Próximo uso

Após as decisões, criar contratos de ferramentas, conjunto de avaliação e política versionada. Até
lá, este documento orienta revisão e não habilita IA ou campanha em produção.
