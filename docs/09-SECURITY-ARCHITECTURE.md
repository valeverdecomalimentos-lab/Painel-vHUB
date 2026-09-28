# Segurança e Privacidade — Painel vHUB (rascunho)

- **Status:** Baseline aceita para implementação incremental
- **Data:** 2026-09-25
- **Pré-condição:** produzir runbooks e testes de restauração, handoff e incidente
- **Regra:** este documento não constitui parecer jurídico nem autoriza coleta de dados reais

## Objetivo

Proteger instalação, dados da loja, clientes, credenciais e comunicação, reduzindo exposição por
Electron, integrações, IA, backup e suporte sem presumir multi-tenancy ou requisitos legais não confirmados.

## Ativos e ameaças

| Ativo             | Ameaças principais                             | Controles candidatos                                  |
| ----------------- | ---------------------------------------------- | ----------------------------------------------------- |
| Segredos e sessão | vazamento, replay, exportação indevida         | cofre, rotação, redaction, revogação                  |
| PII e histórico   | acesso excessivo, backup indevido              | minimização, autorização, retenção e auditoria        |
| Cobrança          | alteração ou comunicação indevida              | lembrete interno, revisão humana e testes             |
| Consentimento     | campanha após opt-out, alteração não rastreada | decisão determinística e append-only lógico           |
| IPC Electron      | canal genérico, payload malformado             | allowlist, schema, preload mínimo e CSP               |
| IA                | prompt injection, alucinação, exfiltração      | contexto mínimo, tools allowlist, validação e handoff |
| Update e licença  | pacote adulterado, revogação destrutiva        | assinatura, hash, rollback e separação de dados       |

## Fronteiras de confiança

```text
renderer não confiável -> preload validado -> main/application -> domínio
                                                          -> adapters externos
```

- Renderer nunca acessa filesystem, banco, rede ou segredo diretamente.
- Preload expõe comandos tipados e rejeita canais não registrados.
- Main não confia em parâmetros vindos do renderer, Consumer ou WhatsApp.
- Adapters externos são considerados não confiáveis e têm timeout, limite e validação.

## Identidade e autorização

- Cada comando carrega contexto de instalação, ator e finalidade.
- Autorização é verificada no caso de uso, não apenas na tela.
- Operações sensíveis exigem confirmação explícita e, quando aplicável, reautenticação.
- Logs de autorização registram decisão e correlação, nunca segredo ou token.

## Dados e privacidade por desenho

1. Coletar somente campos necessários ao caso de uso.
2. Separar identificador interno de telefone e conteúdo de mensagem.
3. Redigir PII em diagnóstico e limitar exportação por categoria.
4. Aplicar retenção e exclusão conforme D-07, sem apagar auditoria necessária sem decisão.
5. Não enviar histórico inteiro ou base de clientes ao provedor de IA.
6. Não assumir consentimento de campanha por uma mensagem recebida.

## Electron e IPC

- context isolation, sandbox e `nodeIntegration` desabilitado no renderer;
- CSP e navegação restrita a origem esperada;
- validação de schema em preload e main;
- payloads serializáveis, versionados e com limite de tamanho;
- tratamento de erro sem stack sensível na interface;
- testes de isolamento e tentativa de canal desconhecido.

## Segredos, backups e suporte

Segredos seguem o ADR-0013: armazenamento protegido, rotação, revogação e redaction. Diagnósticos
devem usar manifesto explícito do conteúdo e bloquear sessão WhatsApp, chaves e tokens. Suporte não
recebe acesso implícito à instalação; qualquer sessão assistida deve ser temporária, auditada e revogável.

## Atualizações e cadeia de suprimentos

- artefatos assinados e verificados antes de instalar;
- dependências fixadas e auditadas no pipeline;
- SBOM e hashes por release;
- rollback preserva dados e permite diagnóstico;
- update não contorna licença nem altera política de consentimento.

## Resposta a incidentes

1. Detectar e classificar sem expor o conteúdo do incidente.
2. Conter: revogar sessão/segredo, pausar adapter ou campanha, preservar evidência.
3. Recuperar por backup validado e rotação de credenciais.
4. Registrar impacto, timeline, versão e ações corretivas.
5. Revisar ADR, testes e controles antes de reativar a capacidade.

## Verificação mínima

- testes de IPC e sandbox;
- varredura de segredo em Git, logs e artefatos;
- testes de autorização por instalação e ator;
- testes de opt-out sob falha de adapter;
- testes de prompt injection e exfiltração;
- restauração e rotação em ambiente descartável;
- revisão manual de permissões do instalador e do update.

## Decisões aplicadas

- D-01 define escopo de isolamento entre lojas.
- D-04 define consentimento e supressão.
- D-07 define retenção, exclusão e atendimento ao titular.
- D-09 veda automação e lote; qualquer envio cordial exige confirmação individual e política válida.
- D-10 define recuperação e revogação de segredos/sessão.

## Próximo uso

Transformar ameaças em requisitos testáveis, revisar configurações do Electron e produzir runbook
de incidente antes de conectar dados ou contas reais.
