# ADR-0009 — Provedor de IA, Custos e Fallback

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §17, §20, §30, §39, §73, §98, §103

## Context

O legado usa Gemini e OpenAI para copilot interno. O alvo quer atendimento ao cliente, consulta de
cardápio, respostas operacionais e automações por padrão de compra. A configuração deve ser feita
no front-end, mas o sistema também tratará nomes, histórico, saldos, mensagens, credenciais e custo
de chamadas.

O contexto de IA atual já reduz campos, mas ainda envia nome, saldo e histórico de compra. A IA não
pode receber a base inteira, decidir descadastro, calcular cobrança ou executar uma ação fora de uma
ferramenta autorizada.

## Problem

Quem fornece e paga o provedor de IA, quais dados podem sair da instalação e como o produto continua
seguro quando o modelo, a rede ou o orçamento não estiver disponível?

## Options

- **A — BYOK (chave da empresa):** o cliente fornece a chave no painel; ela é cifrada localmente e o
  custo do provedor é responsabilidade da empresa.
- **B — Serviço vHUB:** a vHUB fornece o acesso, controla limites e cobra ou inclui consumo no plano;
  dados passam por uma infraestrutura sob responsabilidade da vHUB.
- **C — Local/híbrido:** intenções e respostas de baixo risco usam modelo local ou regras; chamadas
  externas ficam limitadas a tarefas autorizadas e configuráveis.
- **D — Abstração multi-provider:** o produto mantém um contrato único, com BYOK, serviço vHUB ou
  modelo local escolhidos por instalação após política e capacidade serem validadas.

## Evaluation

| Critério                       | A — BYOK        | B — vHUB         | C — local/híbrido | D — abstração  |
| ------------------------------ | --------------- | ---------------- | ----------------- | -------------- |
| Controle do custo pela empresa | forte           | depende do plano | forte             | configurável   |
| Simplicidade comercial         | média           | alta             | baixa             | média          |
| Privacidade local              | média           | depende do fluxo | forte             | configurável   |
| Qualidade e capacidade         | alta            | alta             | variável          | alta           |
| Fallback sem rede              | fraco           | fraco            | forte             | configurável   |
| Suporte e diagnóstico          | exige redaction | centralizado     | local             | exige contrato |
| Dependência da vHUB            | baixa           | alta             | média             | configurável   |
| Complexidade de implementação  | média           | alta             | alta              | alta           |

## Decision

**Ainda não decidido.**

### Proposta técnica

Adotar **D — abstração multi-provider**, com estas regras mínimas:

- credenciais, modelo, limite e orçamento são configuração da instalação, nunca constantes no código;
- `AIProvider` é uma porta; domínio e atendimento não importam SDK de Gemini, OpenAI ou outro;
- contexto é montado localmente por intenção e por orçamento mínimo;
- ações sensíveis usam ferramentas determinísticas e confirmação, não texto livre do modelo;
- descadastro, supressão, cobrança, cálculo, autorização e handoff humano não dependem do modelo;
- indisponibilidade gera fallback seguro: resposta limitada, fila para operador ou retry classificado;
- logs e diagnósticos registram provider, modelo, latência, custo estimado e correlação, nunca chave,
  prompt completo ou PII desnecessária;
- a opção comercial A, B ou C deve ser escolhida por instalação somente após licenciamento,
  privacidade e suporte estarem definidos.

Para o primeiro MVP, a proposta operacional é começar com **A — BYOK**, caso o proprietário aceite
que cada empresa forneça e pague sua chave. A vHUB não deve cobrar consumo de IA antes de existir um
plano comercial, medição, limites, termos e recuperação definidos.

Essa é uma proposta técnica e comercial pendente. O proprietário deve responder D-05 informando
responsável pela chave, pagamento, limite mensal, modelos, dados que podem sair e fallback.

## Consequences

Se A for aceita:

- o onboarding precisa validar chave, provider, modelo, limite e teste controlado;
- perda, rotação e revogação da chave são responsabilidade compartilhada com instrução no painel;
- diagnóstico nunca pode exportar o segredo;
- indisponibilidade da empresa não pode bloquear descadastro ou resposta operacional segura.

Se B for aceita:

- a vHUB assume custo, disponibilidade, proteção, retenção e comunicação de incidente;
- o plano precisa de limites por instalação e comportamento após exceder orçamento;
- o tráfego de PII e financeiro exige governança específica.

Se C for aceita:

- o produto precisa distribuir e atualizar modelos locais, medir hardware e tratar qualidade variável;
- intents de baixo risco devem ser definidos sem depender de geração livre;
- suporte precisa distinguir erro de regra, modelo local e provider externo.

Se D for aceita:

- testes de contrato devem comparar capacidades e não prompts específicos;
- cada provider declara limites, ferramentas, retenção, custo e disponibilidade;
- troca de provider não pode repetir envio nem perder auditoria de decisão.

## Rejected Alternatives

Nenhuma opção foi rejeitada definitivamente; o status é **Proposto**. A proposta de abstração não
autoriza oferecer todos os providers nem permite que o usuário cole uma chave em logs, JSON comum ou
chat de suporte.

## Migration Impact

O copilot legado deve ser caracterizado como leitura/rascunho antes de virar atendimento. Prompts,
histórico, cache e contexto precisam de dono único, versão, retenção e redaction. A migração não pode
enviar automaticamente o histórico existente para um novo provider.

Fixtures devem cobrir: provider indisponível, limite excedido, resposta inválida, ferramenta não
autorizada, contexto acima do orçamento, pedido de descadastro e escalonamento humano.

## Future Revisit Conditions

Reabrir este ADR se ocorrer qualquer uma destas condições:

1. a vHUB lançar plano que inclua consumo de IA;
2. custo mensal superar o limite comercial definido por instalação;
3. provider alterar retenção, preço, disponibilidade ou capacidade essencial;
4. um modelo local alcançar qualidade e custo aprovados para uma categoria de uso;
5. requisitos de privacidade proibirem o fluxo de dados atual.
