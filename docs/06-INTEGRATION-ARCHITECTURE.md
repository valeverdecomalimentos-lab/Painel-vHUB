# Arquitetura de Integrações e Adapters — Painel vHUB (rascunho)

- **Status:** Aceito para contratos e fakes
- **Data:** 2026-09-27
- **Pré-condição:** transformar ports aceitos em contratos versionados
- **Regra:** não conectar contas, testar credenciais ou escolher fornecedor com base neste documento

## Objetivo

Isolar integrações externas atrás de ports estáveis, com falhas classificadas, retries seguros,
idempotência, observabilidade sanitizada e substituição de fornecedor sem alterar o domínio.

## Mapa de adapters

| Integração          | Port candidato        | Entrada/saída                       | Estado externo                    | Decisão bloqueadora |
| ------------------- | --------------------- | ----------------------------------- | --------------------------------- | ------------------- |
| WhatsApp            | `CanalMensageria`     | mensagem normalizada / envio        | sessão, limite, status de entrega | D-02, D-04, D-10    |
| Consumer/Firebird   | `FonteConsumer`       | snapshot / relatório                | conexão, schema e volume          | D-03                |
| Provedor de IA      | `ProvedorIa`          | contexto mínimo / saída estruturada | quota, custo e modelo             | D-05                |
| Google Drive/backup | `ArmazenamentoBackup` | manifesto e payload autorizado      | permissão, quota e versão         | D-07, D-10          |
| Atualização         | `ServicoAtualizacao`  | versão / artefato assinado          | canal, hash e rollback            | distribuição vHUB   |

## Contrato transversal

Todo adapter deve:

1. receber um contexto de instalação e correlação, nunca configuração global implícita;
2. validar entrada e saída em fronteira, removendo campos inesperados;
3. devolver sucesso, falha transitória, falha permanente ou reautenticação requerida;
4. ser idempotente quando a operação produzir efeito externo;
5. registrar métricas e erros sanitizados, sem token, prompt completo ou PII desnecessária;
6. permitir health check sem executar envio, cobrança ou alteração destrutiva;
7. declarar versão do adapter e capacidades suportadas.

## Retries e idempotência

- Retry só ocorre para falha classificada como transitória e respeita orçamento e backoff.
- Envio externo usa chave de idempotência por instalação, finalidade e mensagem lógica.
- Timeout não confirma nem nega entrega; o estado vira `indeterminado` até reconciliação.
- Operações destrutivas, exclusões e rotações não repetem automaticamente sem confirmação.
- Circuit breaker impede tempestade quando o provedor está indisponível.

## Mensageria

O MVP usa automação web compatível com o legado, isolada atrás de `CanalMensageria`. O adapter
normaliza entrada e saída, direção, texto, mídia, timestamp e identificador externo; a aplicação
deduplica, rejeita mensagem própria e decide conversa, consentimento, finalidade e resposta.

Existe no máximo um navegador e uma sessão para a loja ativa. Inicialização é protegida por mutex,
a fila aplica backpressure e toda intenção é persistida antes do efeito externo. Perda de sessão,
falha de autenticação ou saúde inconsistente pausa a fila. QR e reconexão exigem ação explícita; a
retomada exige reconciliação e não reenvia resultado indeterminado.

Detalhes operacionais e critérios de teste estão em
[`docs/integrations/whatsapp-web.md`](integrations/whatsapp-web.md).

## Consumer/Firebird

O adapter deve preferir conexão somente leitura, consulta parametrizada, limite de volume e timeout.
O resultado segue staging e snapshot fechado. Nenhuma operação de escrita no Consumer é presumida.
No MVP, cada loja configura sua pasta de backups no Google Drive e o sistema seleciona o backup válido
mais recente a cada 30 minutos por padrão. Leitura ao vivo só será considerada após os controles do
ADR-0007; quando autorizada, o Drive permanece como fallback para indisponibilidade ou desligamento
do Firebird.

## IA

O adapter recebe contexto mínimo, ferramentas permitidas, orçamento e política de fallback. Não
recebe segredos, banco inteiro, histórico irrelevante ou instrução para ignorar consentimento. Saída
deve ser estruturada e validada antes de virar resposta ou comando.

## Backup e update

- Backup separa manifesto, configuração e referências de segredo; restauração é validada antes de aplicar.
- Update verifica assinatura, hash, compatibilidade de schema e caminho de rollback.
- Falha de rede deixa a instalação em estado operacional seguro conforme o ADR aceito.

## Testes necessários após aprovação

- contract tests por adapter;
- testes de timeout, retry, duplicidade e reconciliação;
- testes com credenciais ausentes ou revogadas;
- teste de isolamento entre instalações;
- testes de redaction e ausência de segredo em logs;
- testes de rollback de update e restauração de backup.

## Próximo uso

Transformar `CanalMensageria`, `ProvedorIa`, ferramentas e cofres em contratos versionados. Começar
com fakes; nenhum segredo, sessão ou envio real é conectado antes dos testes de fronteira.
