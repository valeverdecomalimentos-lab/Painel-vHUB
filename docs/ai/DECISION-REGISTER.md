# Registro de Decisões — Painel vHUB

Complemento aceito em 2026-10-10: publicação diária editável, pedidos com finalização humana,
validade financeira de origem e acompanhamento diário de backup estão no
[ADR-0016](../decisions/0016-validade-consumer-e-pedidos-assistidos.md).

> Registro das decisões humanas que governam a arquitetura. D-01 a D-10 foram concluídas em
> 2026-09-28; mudanças materiais exigem reabertura do ADR correspondente.

## Como responder

Responda pelo identificador, por exemplo: `D-01: uma loja por instalação; D-02: manter o canal
atual no MVP, com adapter substituível`. Se uma opção não estiver adequada, descreva a regra
desejada. A resposta deve refletir a operação comercial real, não uma preferência técnica.

## Painel

| ID   | Decisão necessária                  | Estado                | Bloqueia                        |
| ---- | ----------------------------------- | --------------------- | ------------------------------- |
| D-01 | Lojas por instalação                | confirmado            | modelo de dados e licenciamento |
| D-02 | Canal WhatsApp                      | confirmado            | adapter web e contingência      |
| D-03 | Fonte Consumer/Firebird             | confirmado            | importação, sync e segurança    |
| D-04 | Consentimento e política de envio   | confirmado            | campanha e atendimento          |
| D-05 | IA, custos e fallback               | confirmado            | configuração e atendimento      |
| D-06 | Licença, ativação e offline         | confirmado            | update e suporte comercial      |
| D-07 | Governança, retenção e exclusão     | confirmado            | dados, backup e diagnóstico     |
| D-08 | Fronteira vHUB versus marca da loja | confirmado            | tema, installer e suporte       |
| D-09 | Regras financeiras não comprovadas  | confirmado para o MVP | cobrança e testes               |
| D-10 | Backup de segredos e sessão         | confirmado            | recuperação e suporte           |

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

**Decisão aceita:** adapter substituível com automação web ativa no MVP. Perda de sessão pausa a
fila, exige reconexão manual e reconciliação e nunca provoca reenvio automático. O proprietário
assume as decisões legais e comerciais do canal; a engenharia assume estabilidade, desempenho,
observabilidade e prevenção de duplicidade.

ADR aceito: `docs/decisions/0006-whatsapp-channel.md`.

## D-03 — Fonte Consumer/Firebird

**Evidência:** o legado restaura backup ou consulta cópia isolada; não existe integração viva segura.

**Opções:**

- somente snapshots importados;
- snapshot agendado a partir de uma cópia operacional autorizada;
- leitura ao vivo, com janela, credencial, driver, concorrência e rollback definidos.

**Impacto:** risco ao PDV, frescor do saldo, performance, credenciais e responsabilidade por dados.

**Decisão confirmada:** no MVP, cada loja configura uma pasta pública do Google Drive e o sistema
consulta o backup válido mais recente a cada 30 minutos por padrão. Uma futura leitura Firebird
autorizada poderá assumir a fonte principal, mantendo o Drive como fallback.

ADR aceito para o MVP: `docs/decisions/0007-consumer-source.md`.

## D-04 — Consentimento e política de envio

**Evidência:** o legado não registra finalidade, opt-in, opt-out ou supressão persistente; campanhas
consideram clientes elegíveis pelo telefone.

**Decisão aceita:** política separada por finalidade, opt-out imediato, reentrada explícita, janela
09:00–18:00, retenção proativa no máximo a cada 14 dias e aprovação humana. Atendimento iniciado
pelo cliente não concede autorização para campanha. O cliente escolhe bloquear divulgação,
lembretes, cobrança cordial ou todas as mensagens proativas; o atendimento solicitado continua
disponível. Cobrança nunca é automática.

ADR aceito: `docs/decisions/0008-consent-and-suppression.md`.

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

**Decisão aceita:** política local por categoria, prazos configuráveis, exclusão e exportação
auditadas e restauração validada sem reativar filas ou autorizações.

ADR aceito: `docs/decisions/0011-data-governance-retention.md`.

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

**Decisão aceita para o MVP:** todo saldo positivo válido pode aparecer como informação ao
administrador, sem limiar obrigatório. O produto preserva origem e data, não infere vencimento,
juros, desconto ou acordo e nunca envia cobrança automaticamente. Cliente consulta apenas o próprio
saldo após vínculo único do telefone e opção da loja habilitada.

ADR aceito: `docs/decisions/0014-assisted-collections.md`.

## D-10 — Backup de segredos e sessão

**Evidência:** caminhos, chaves, sessão WhatsApp e configuração precisam ser operáveis pelo cliente,
mas não podem vazar em Git, diagnóstico ou backup comum.

**Decisão aceita:** recuperação local protegida, exportação portátil somente de configuração não
sensível e reconexão por QR. Credenciais e sessão não são portáteis e não entram em diagnóstico,
Git, backup comum ou pasta Consumer.

ADR aceito: `docs/decisions/0013-secrets-and-session-backup.md`.

## Critério de encerramento

Uma decisão sai deste registro somente quando: a resposta do proprietário está registrada, as
consequências foram aceitas, o ADR correspondente foi criado ou atualizado, o grafo foi ligado e
os documentos dependentes deixaram de conter a pendência.

## Respostas do proprietário — 2026-09-27

As respostas abaixo registram a direção de produto recebida e os parâmetros técnicos aceitos.

### D-01 — Lojas por instalação

Aceita a opção **C**: uma instalação pode manter várias lojas configuradas, mas somente uma loja
opera por vez. A troca de loja é uma troca de contexto operacional, não operação simultânea.

### D-02 — Canal WhatsApp

Confirmação de 2026-09-28: o produto mantém porta substituível e usa automação web compatível com o
legado como adapter ativo do MVP. O proprietário assume as decisões legais e comerciais do canal.
Em perda de sessão ou estado inconsistente, a engenharia pausa a fila, exige reconexão manual e
reconciliação e não executa failover ou reenvio silencioso.

### D-03 — Fonte Consumer/Firebird

O MVP usa snapshot agendado de cópia operacional autorizada. Leitura ao vivo é uma expansão futura,
somente após janela, credencial, driver, concorrência e rollback estarem definidos. Google Drive deve
ser suportado para automação de backup; a arquitetura deve permitir fontes de banco além do Consumer,
sem implementar adaptadores não priorizados. Falta definir frequência máxima do snapshot.

Complemento de 2026-09-28: cada cliente informa a própria pasta do Google Drive; nenhum link é
embutido como padrão. O sistema deve selecionar o backup válido mais recente e usar essa fonte como
fallback quando uma futura leitura Firebird autorizada falhar ou estiver desligada. O fluxo real do
legado confirma intervalo padrão de 30 minutos, deduplicação e preservação do último snapshot válido.

Confirmação de 2026-09-28: o MVP mantém o comportamento do legado com pasta pública configurável e
intervalo padrão de 30 minutos. Leitura Firebird permanece evolução futura; quando existir, o Drive
continua disponível como fallback. Com isso, D-03 está confirmada para o escopo do MVP.

### D-04 — Consentimento e política de envio

O produto preserva campanhas separadas por objetivo, incluindo cobrança e divulgação, e amplia o
atendimento personalizado: respostas rápidas pré-definidas, IA contextualizada pela loja, consulta de
produtos e recomendações baseadas em histórico. A meta é reduzir envios em massa, evitar bloqueios e
melhorar retenção com atendimento de qualidade. Finalidades, opt-out, reentrada, frequência,
silêncio e cobrança assistida seguem o ADR-0008 aceito.

Complemento de 2026-09-28: retenção deve combinar sinais do histórico Consumer, como dias sem
comprar, ritmo individual, produtos recorrentes e preferência por dia da semana. O exemplo de três
dias sem compra é configurável e só tem valor quando comparado ao comportamento daquele cliente. A
IA pode explicar a oportunidade e redigir uma mensagem, mas a elegibilidade permanece determinística
e subordinada a consentimento, supressão, frequência, disponibilidade do produto e frescor do dado.
Essas regras autorizam somente os fluxos limitados e auditáveis definidos no ADR-0008.

Complemento de 2026-09-29: `PARAR` bloqueia todas as finalidades proativas imediatamente, enquanto
comandos e menu de preferências permitem recusa granular de divulgação, retenção e cobrança cordial.
Cada alteração recebe confirmação determinística e só pode ser revertida por manifestação explícita.

### D-05 — IA, custos e fallback

A chave do provedor é do cliente e fica armazenada localmente. Intenções de baixo risco podem usar
modelo local ou híbrido. A indisponibilidade de IA não pode interromper as demais automações.

### D-06 — Licença, ativação e offline

O produto será vendido como licença vitalícia distribuída a clientes pagantes, sem ativação em runtime.
Não haverá entitlement, assinatura recorrente, grace period ou bloqueio online.

### D-07 — Governança, retenção e exclusão

O produto tratará PII, histórico de compras, cobrança, mensagens e credenciais para melhorar retenção,
sem comportamento abusivo ou disparos em massa.

Pacote técnico aceito no ADR-0011: histórico de compras por 13 meses, mensagens por 180 dias,
auditoria por 12 meses, snapshot bruto por até 7 dias e 14 backups diários, todos configuráveis e
com restauração em área temporária.

### D-08 — vHUB versus marca da loja

vHUB permanece no ícone do programa e nos créditos de rodapé. A identidade visual operacional deve
ser configurável pela loja. Vale Verde pode ser usada somente como exemplo de configuração, jamais
como identidade fixa. O ícone oficial `Void-Cla` continua pendente de fornecimento pelo proprietário.

### D-09 — Regras financeiras não comprovadas

Confirmação de 2026-09-28: informações financeiras são prioritariamente informativas para
administradores. O produto cria lembrete para revisão individual e nunca envia, agenda, reenvia ou
aprova cobrança automaticamente ou em lote.

O operador pode adiar, descartar, tratar presencialmente ou solicitar uma prévia cordial. O envio
pelo adapter ativo exige revalidação de D-04 e confirmação individual do cliente, valor, texto e
momento. Falha ou resultado indeterminado volta para revisão humana, sem retry automático. O limite
aceito está no ADR-0014.

Complemento de 2026-09-28: todo saldo positivo válido pode gerar lembrete informativo, sem limiar
obrigatório. A tela preserva origem e data; não calcula vencimento, juros, desconto ou acordo. O
cliente só consulta o próprio saldo após vínculo único do telefone e configuração da loja.

Complemento de 2026-10-10: telefones Consumer aparecem separados no perfil; celular e principal
podem identificar o próprio cliente somente por vínculo único. Recados não autoriza financeiro.
Completar campos omitidos do mesmo backup preserva origem e registros fechados. O proprietário
autorizou retomar somente a conversa de teste, preservando histórico e preferências. Retomadas
futuras exigem confirmação individual na interface. Ver ADR-0017.

### D-10 — Backup de segredos e sessão

O produto precisa de backup recuperável e de segurança proporcional à operação interna, sem criar
fricção desnecessária no uso cotidiano. A proteção mínima continua obrigatória: segredo não entra em
Git, logs ou diagnóstico; restauração informa o conteúdo.

Pacote técnico aceito no ADR-0013: recuperação local protegida, exportação portátil apenas de
configuração não sensível e reconexão por QR. Credenciais e sessão não são portáteis e nunca entram
na pasta pública do Consumer.
