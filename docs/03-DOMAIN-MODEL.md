# Modelo de Domínio — Painel vHUB (rascunho para revisão)

- **Status:** Rascunho não normativo
- **Data:** 2026-09-25
- **Pré-condição:** D-01 a D-10 ainda aguardam confirmação do proprietário
- **Regra:** este documento não autoriza persistência, migração ou código de domínio

## Objetivo

Estabelecer uma linguagem comum para o painel comercial vHUB, separando cobrança, campanhas,
atendimento, Consumer e licenciamento. Os termos abaixo são hipóteses derivadas do Discovery e
devem ser confirmados antes de virarem contratos ou tabelas.

## Contextos propostos

| Contexto            | Responsabilidade                                       | Não deve decidir                            |
| ------------------- | ------------------------------------------------------ | ------------------------------------------- |
| Instalação          | identidade operacional, configuração e limites locais  | regras financeiras da loja                  |
| Cliente e contato   | identidade mínima, telefone normalizado e preferências | envio sem política de consentimento         |
| Consentimento       | finalidade, opt-in, opt-out, supressão e reentrada     | conteúdo financeiro                         |
| Cobrança            | títulos, vencimentos, estados e evidências             | canal de transporte                         |
| Catálogo e cardápio | produtos, disponibilidade e publicação diária          | autorização de campanha                     |
| Campanha            | segmento, agenda, fila, tentativa e idempotência       | ignorar supressão                           |
| Atendimento         | conversa, intenção, handoff e resposta                 | executar ferramenta não autorizada          |
| IA governada        | contexto mínimo, ferramentas permitidas e fallback     | inventar preço, cobrança ou disponibilidade |
| Consumer            | snapshot, origem, reconciliação e qualidade            | escrever no Consumer sem autorização        |
| Licenciamento       | entitlement, ativação, limites comerciais e update     | definir cliente ativo da loja               |
| Auditoria           | eventos operacionais, versão e ator                    | armazenar segredo ou PII desnecessária      |

## Entidades candidatas

Estas entidades são nomes de trabalho, não esquema persistido:

- `ContextoInstalacao`: escopo que impede mistura entre loja, credenciais, sessão e marca.
- `PerfilLoja`: nome, identidade visual, timezone e configurações operacionais autorizadas.
- `Contato`: telefone normalizado, origem, vínculo com cliente e estado de preferência.
- `Consentimento`: finalidade, estado, fonte, momento, versão do texto e evidência.
- `TituloCobranca`: referência importada, valor, vencimento, estado e origem, pendente de D-09.
- `Produto` e `CardapioPublicado`: catálogo e versão diária consultável pelo atendimento.
- `Campanha`: finalidade, segmento, janela, política de frequência e estado operacional.
- `Mensagem`: entrada ou saída com canal, correlação, finalidade e resultado sanitizado.
- `Conversa`: sequência de mensagens, intenção, handoff e estado de atendimento.
- `SnapshotConsumer`: extração versionada, checksum, origem, horário e qualidade.
- `Entitlement`: licença assinada, escopo, limites, validade e tolerância offline.
- `SegredoReferenciado`: referência a cofre/armazenamento protegido, nunca valor em claro.

## Invariantes provisórias

1. Toda mensagem de saída tem finalidade, destinatário, política de consentimento e idempotência.
2. Opt-out determinístico prevalece sobre campanha, recomendação da IA e reentrada automática.
3. A IA só consulta ferramentas declaradas e recebe o contexto mínimo necessário.
4. Dados importados preservam origem, versão e qualidade; o snapshot não é confundido com o
   sistema Consumer de produção.
5. Licenciamento, marca e cobrança são contextos distintos, mesmo quando compartilham instalação.
6. Segredos não aparecem em logs, diagnósticos, grafo, Git ou backup comum.
7. Falha de rede, licença ou provedor não apaga dados operacionais nem altera consentimentos.

## Pontos que bloqueiam o modelo final

- D-01 define se `ContextoInstalacao` abriga uma loja ou várias lojas simultâneas.
- D-03 define se `SnapshotConsumer` é importado manualmente, agendado ou ampliado por leitura ao vivo.
- D-04 define estados e finalidades válidos de `Consentimento`.
- D-05 define limites e custos de `IA governada`.
- D-07 e D-10 definem ciclo de vida, exportação e proteção dos dados.
- D-09 define qualquer regra de `TituloCobranca`; nenhuma regra financeira foi inferida aqui.

## Próximo uso

Após as respostas do proprietário, revisar este documento, criar `04-MODULE-BOUNDARIES.md` e só
então derivar contratos, migrations e testes de caracterização. Até lá, manter os nomes como
vocabulário de revisão.
