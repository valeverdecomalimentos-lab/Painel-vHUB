# Modelo de Domínio — Painel vHUB (rascunho para revisão)

- **Status:** Aceito para implementação incremental
- **Data:** 2026-09-27
- **Pré-condição:** nenhuma para domínio puro; adapters reais seguem seus próprios gates
- **Regra:** este documento não autoriza persistência, migração ou código de domínio

## Objetivo

Estabelecer uma linguagem comum para o painel comercial vHUB, separando cobrança, campanhas,
atendimento e Consumer. Os termos abaixo são hipóteses derivadas do Discovery e
devem ser confirmados antes de virarem contratos ou tabelas.

## Contextos propostos

| Contexto            | Responsabilidade                                       | Não deve decidir                            |
| ------------------- | ------------------------------------------------------ | ------------------------------------------- |
| Instalação          | identidade operacional, configuração e limites locais  | regras financeiras da loja                  |
| Cliente e contato   | identidade mínima, telefone normalizado e preferências | envio sem política de consentimento         |
| Relacionamento      | sinais, oportunidades e evidências de retenção         | autorizar ou transportar mensagem           |
| Consentimento       | finalidade, opt-in, opt-out, supressão e reentrada     | conteúdo financeiro                         |
| Cobrança            | evidências, lembretes e solicitação unitária           | adapter, transporte e cobrança automática   |
| Catálogo e cardápio | produtos, disponibilidade e publicação diária          | autorização de campanha                     |
| Campanha            | segmento, agenda, fila, tentativa e idempotência       | ignorar supressão                           |
| Atendimento         | conversa, intenção, handoff e resposta                 | executar ferramenta não autorizada          |
| IA governada        | contexto mínimo, ferramentas permitidas e fallback     | inventar preço, cobrança ou disponibilidade |
| Consumer            | snapshot, origem, reconciliação e qualidade            | escrever no Consumer sem autorização        |
| Auditoria           | eventos operacionais, versão e ator                    | armazenar segredo ou PII desnecessária      |

## Entidades candidatas

Estas entidades são nomes de trabalho, não esquema persistido:

- `ContextoInstalacao`: escopo que impede mistura entre loja, credenciais, sessão e marca.
- `PerfilLoja`: nome, identidade visual, timezone e configurações operacionais autorizadas.
- `Contato`: telefone normalizado, origem, vínculo com cliente e estado de preferência.
- `OportunidadeRetencao`: sinais comportamentais, evidências, confiança, validade e bloqueios.
- `Consentimento`: finalidade, estado, fonte, momento, versão do texto e evidência.
- `EvidenciaFinanceira`: saldo importado, origem, data, fingerprint e referências não canceladas.
- `LembreteCobranca`: evidência versionada para revisão individual e origem de solicitação unitária.
- `SolicitacaoEnvio`: intenção idempotente criada somente após política e confirmação individual.
- `Produto` e `CardapioPublicado`: catálogo e versão diária consultável pelo atendimento.
- `Campanha`: finalidade, segmento, janela, política de frequência e estado operacional.
- `Mensagem`: entrada ou saída com canal, correlação, finalidade e resultado sanitizado.
- `Conversa`: sequência de mensagens, intenção, handoff e estado de atendimento.
- `SessaoAtendimento`: menu, expiração, modo automático/humano e correlação da conversa.
- `PublicacaoCardapio`: imagem, texto, data, timezone, validade e versão publicada pela loja.
- `SnapshotConsumer`: extração versionada, checksum, origem, horário e qualidade.
- `SegredoReferenciado`: referência a cofre/armazenamento protegido, nunca valor em claro.

## Invariantes provisórias

1. Toda mensagem de saída tem finalidade, destinatário, política de consentimento e idempotência.
2. Opt-out determinístico prevalece sobre campanha, recomendação da IA e reentrada automática.
3. A IA só consulta ferramentas declaradas e recebe o contexto mínimo necessário.
4. Dados importados preservam origem, versão e qualidade; o snapshot não é confundido com o
   sistema Consumer de produção.
5. Marca e cobrança são contextos distintos, mesmo quando compartilham instalação.
6. Segredos não aparecem em logs, diagnósticos, grafo, Git ou backup comum.
7. Falha de rede ou provedor não apaga dados operacionais nem altera consentimentos.
8. Oportunidade de retenção não equivale a autorização de contato e não depende de decisão opaca da IA.
9. Cobrança não possui envio automático, retry implícito ou aprovação em lote; uma solicitação
   unitária depende de revalidação e confirmação humana individual.

## Decisões aplicadas ao modelo

- D-01 foi aceita: `ContextoInstalacao` mantém várias lojas configuradas e uma ativa por vez; as
  regras normativas estão em [`docs/domains/instalacao.md`](domains/instalacao.md).
- D-03 foi aceita para o MVP: snapshot a cada 30 minutos por pasta pública do Drive configurada pela loja e fallback futuro do Firebird;
  as regras caracterizadas estão em
  [`docs/domains/fonte-consumer.md`](domains/fonte-consumer.md), com parâmetros ainda pendentes.
- D-04 define estados e finalidades válidos de `Consentimento`.
- D-05 foi aceita: IA BYOK/local-híbrida não interrompe automações quando indisponível.
- D-07 e D-10 definem ciclo de vida, exportação e proteção dos dados.
- D-09 aceita todo saldo positivo válido como informação, sem cálculo novo, e mantém cobrança
  individual em [`docs/domains/cobranca-assistida.md`](domains/cobranca-assistida.md).
- ADR-0015 define conversa, menu, ferramentas, handoff, cardápio, produto, PIX e saldo próprio em
  [`docs/domains/atendimento-personalizado.md`](domains/atendimento-personalizado.md).

## Próximo uso

Revisar este documento contra os domínios aceitos e só então derivar contratos,
migrations e testes de caracterização. Até lá, manter os nomes como vocabulário de revisão.
