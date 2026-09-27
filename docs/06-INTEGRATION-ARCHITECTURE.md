# Arquitetura de Integrações e Adapters — Painel vHUB (rascunho)

- **Status:** Rascunho não normativo
- **Data:** 2026-09-25
- **Pré-condição:** D-02, D-03, D-05, D-06 e D-10 aguardam confirmação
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
| Licenciamento       | `ServicoLicenca`      | identidade / entitlement            | validade, grace period e limites  | D-06                |
| Atualização         | `ServicoAtualizacao`  | versão / artefato assinado          | canal, hash e rollback            | D-06                |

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

O adapter de WhatsApp normaliza remetente, texto, mídia, timestamp e identificador externo. A
aplicação decide consentimento, intenção e resposta. O adapter não segmenta clientes, não escolhe
campanha e não interpreta regras financeiras.

## Consumer/Firebird

O adapter deve preferir conexão somente leitura, consulta parametrizada, limite de volume e timeout.
O resultado segue staging e snapshot fechado. Nenhuma operação de escrita no Consumer é presumida;
leitura ao vivo e frequência serão decididas em D-03.

## IA

O adapter recebe contexto mínimo, ferramentas permitidas, orçamento e política de fallback. Não
recebe segredos, banco inteiro, histórico irrelevante ou instrução para ignorar consentimento. Saída
deve ser estruturada e validada antes de virar resposta ou comando.

## Backup, licença e update

- Backup separa manifesto, configuração e referências de segredo; restauração é validada antes de aplicar.
- Licença valida entitlement e limites, mas não apaga dados nem altera consentimento.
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

Após D-02, D-03, D-05, D-06 e D-10, transformar os ports em contratos versionados e escolher
adapters concretos. Até lá, nenhum provedor deve ser tratado como decisão arquitetural.
