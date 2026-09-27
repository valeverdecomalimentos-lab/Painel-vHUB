# Registro de Decisões Pendentes — Painel vHUB

> Briefs para decisões humanas que bloqueiam a arquitetura. Nenhuma linha abaixo é decisão aceita.
> Após resposta do proprietário, cada escolha estrutural vira ADR em `docs/decisions/`.

## Como responder

Responda pelo identificador, por exemplo: `D-01: uma loja por instalação; D-02: manter o canal
atual no MVP, com adapter substituível`. Se uma opção não estiver adequada, descreva a regra
desejada. A resposta deve refletir a operação comercial real, não uma preferência técnica.

## Painel

| ID   | Decisão necessária                  | Estado                  | Bloqueia                        |
| ---- | ----------------------------------- | ----------------------- | ------------------------------- |
| D-01 | Lojas por instalação                | aguardando proprietário | modelo de dados e licenciamento |
| D-02 | Canal WhatsApp                      | aguardando proprietário | adapter, risco e distribuição   |
| D-03 | Fonte Consumer/Firebird             | aguardando proprietário | importação, sync e segurança    |
| D-04 | Consentimento e política de envio   | aguardando proprietário | campanha e atendimento          |
| D-05 | IA, custos e fallback               | aguardando proprietário | configuração e atendimento      |
| D-06 | Licença, ativação e offline         | aguardando proprietário | update e suporte comercial      |
| D-07 | Governança, retenção e exclusão     | aguardando proprietário | dados, backup e diagnóstico     |
| D-08 | Fronteira vHUB versus marca da loja | aguardando proprietário | tema, installer e suporte       |
| D-09 | Regras financeiras não comprovadas  | aguardando proprietário | cobrança e testes               |
| D-10 | Backup de segredos e sessão         | aguardando proprietário | recuperação e suporte           |

## D-01 — Lojas por instalação

**Evidência:** o legado é uma instalação operacional de uma loja; o alvo será comercializado para
várias empresas. O modelo simultâneo ainda não foi escolhido.

**Opções:**

- uma loja ativa por instalação, com migração futura possível;
- várias lojas simultâneas, com isolamento de dados, credenciais, sessão e permissões;
- uma instalação com várias lojas configuradas, mas somente uma operação ativa por vez.

**Impacto:** altera chaves de dados, UX, sessão WhatsApp, branding, backup, licença e update.

**Resposta necessária:** escolher uma opção e informar se uma empresa pode trocar a loja ativa sem
reinstalar.

ADR preparado para revisão: `docs/decisions/0005-installation-scope.md`.

## D-02 — Canal WhatsApp

**Evidência:** o legado usa automação web funcional; o risco comercial e operacional está registrado
no Discovery. O domínio precisa ser independente do canal.

**Opções:**

- continuar com automação web no primeiro produto comercial;
- exigir API oficial desde o início;
- manter um adapter compatível com ambos e liberar somente o canal aprovado por instalação.

**Impacto:** custo, aprovação de conta, limites de envio, sessão, suporte, compliance e desenho do
adapter. Não iniciar envio novo antes da política de canal ser aceita.

**Resposta necessária:** canal permitido no MVP, responsabilidade por bloqueio da conta e plano de
contingência.

ADR preparado para revisão: `docs/decisions/0006-whatsapp-channel.md`.

## D-03 — Fonte Consumer/Firebird

**Evidência:** o legado restaura backup ou consulta cópia isolada; não existe integração viva segura.

**Opções:**

- somente snapshots importados;
- snapshot agendado a partir de uma cópia operacional autorizada;
- leitura ao vivo, com janela, credencial, driver, concorrência e rollback definidos.

**Impacto:** risco ao PDV, frescor do saldo, performance, credenciais e responsabilidade por dados.

**Resposta necessária:** fonte autorizada no MVP e frequência máxima de atualização.

ADR preparado para revisão: `docs/decisions/0007-consumer-source.md`.

## D-04 — Consentimento e política de envio

**Evidência:** o legado não registra finalidade, opt-in, opt-out ou supressão persistente; campanhas
consideram clientes elegíveis pelo telefone.

**Regra técnica já proposta:** descadastro determinístico, imediato e prioritário; nenhuma campanha
consulta somente a IA.

**Resposta necessária:** finalidades permitidas, palavras/comandos de saída, reentrada, frequência
máxima, horários de silêncio, tratamento de cobrança transacional e responsável pela aprovação.

ADR preparado para revisão: `docs/decisions/0008-consent-and-suppression.md`.

## D-05 — IA, custos e fallback

**Evidência:** o legado usa provedores externos para copilot; o alvo quer atendimento ao cliente e
configuração pelo front.

**Opções:**

- chave do cliente armazenada localmente;
- serviço vHUB com cobrança/limite por instalação;
- modelo local ou híbrido para intenções de baixo risco.

**Resposta necessária:** quem fornece a chave, quem paga, limite mensal, modelos permitidos, dados
que podem sair da máquina, fallback sem IA e quando escalar para pessoa.

ADR preparado para revisão: `docs/decisions/0009-ai-provider-governance.md`.

## D-06 — Licença, ativação e offline

**Evidência:** o produto será comercializado e precisa de update/supporte; não há licença no legado.

**Resposta necessária:** plano, ativação, renovação, grace period, limite de dispositivos/lojas,
funcionamento offline, revogação, transferência e modo de emergência.

ADR preparado para revisão: `docs/decisions/0010-licensing-and-activation.md`.

## D-07 — Governança, retenção e exclusão

**Evidência:** o sistema tratará PII, histórico de compras, cobrança, mensagens e credenciais.

**Resposta necessária:** prazos por categoria, exportação, exclusão, restauração, controlador,
operadores, provedores externos, atendimento a titular e retenção de auditoria.

ADR preparado para revisão: `docs/decisions/0011-data-governance-retention.md`.

## D-08 — vHUB versus marca da loja

**Evidência:** Vale Verde é apenas o legado; vHUB é o produto comercial; identidade visual da loja
precisa ser configurável sem fork.

**Proposta não aprovada:** vHUB permanece publisher, assinatura, update e identidade de suporte;
loja controla nome operacional, logo, cores, textos e cardápio.

**Resposta necessária:** onde a marca vHUB deve aparecer obrigatoriamente e quais ativos podem ser
substituídos. O ícone oficial `Void-Cla` ainda será fornecido.

ADR preparado para revisão: `docs/decisions/0012-branding-and-white-label.md`.

## D-09 — Regras financeiras não comprovadas

**Evidência:** o legado tem cobrança real, mas qualquer diferença de cálculo, vencimento, juros,
PIX, desconto ou comunicação pode gerar dano financeiro.

**Resposta necessária:** confirmar fonte de cada regra, tolerâncias, arredondamento, moeda, timezone,
cancelamento, estorno, comprovante, aprovação humana e testes de caracterização obrigatórios.

## D-10 — Backup de segredos e sessão

**Evidência:** caminhos, chaves, sessão WhatsApp e configuração precisam ser operáveis pelo cliente,
mas não podem vazar em Git, diagnóstico ou backup comum.

**Resposta necessária:** o que pode ser restaurado automaticamente, onde o usuário fornece segredo,
como rotacionar, se a sessão pode ser exportada e qual procedimento existe para perda do dispositivo.

ADR preparado para revisão: `docs/decisions/0013-secrets-and-session-backup.md`.

## Critério de encerramento

Uma decisão sai deste registro somente quando: a resposta do proprietário está registrada, as
consequências foram aceitas, o ADR correspondente foi criado ou atualizado, o grafo foi ligado e
os documentos dependentes deixaram de conter a pendência.
