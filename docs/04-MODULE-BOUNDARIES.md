# Fronteiras de Módulos — Painel vHUB (rascunho para revisão)

- **Status:** Aceito para implementação incremental
- **Data:** 2026-09-27
- **Pré-condição:** testes de arquitetura permanecem obrigatórios
- **Regra:** não criar pastas, contratos ou imports de domínio com base apenas neste rascunho

## Objetivo

Definir limites de responsabilidade para permitir crescimento modular, adapters substituíveis e
isolamento entre cobrança, campanhas, atendimento e Consumer.

## Módulos e donos

| Módulo          | Dono de estado                              | Expõe                                | Não conhece                           |
| --------------- | ------------------------------------------- | ------------------------------------ | ------------------------------------- |
| `instalacao`    | contexto ativo e configuração versionada    | contexto, políticas e versão         | detalhes de canal e banco externo     |
| `identidade`    | perfil da loja e ativos de marca            | identidade validada e fallback       | cobrança e sessão WhatsApp            |
| `cliente`       | contato e vínculo mínimo                    | busca normalizada e preferências     | credenciais e prompt de IA            |
| `retencao`      | sinais e oportunidades comportamentais      | evidências e candidatos priorizados  | autorização e transporte de mensagem  |
| `consentimento` | finalidades, supressões e evidências        | decisão determinística de envio      | preço e regras de segmentação         |
| `cobranca`      | evidências financeiras e lembretes internos | decisão e solicitação unitária       | adapter, transporte e provedor de IA  |
| `catalogo`      | produtos e cardápio publicado               | disponibilidade versionada           | política de campanha                  |
| `campanha`      | segmentos, agenda, fila e idempotência      | comando de envio autorizado          | segredo do canal e cálculo financeiro |
| `atendimento`   | conversa, menu, intenção e handoff          | resposta e solicitação de ferramenta | adapter e implementação do modelo     |
| `ia-governada`  | política de contexto e ferramentas          | decisão estruturada ou fallback      | acesso direto a banco e segredo       |
| `consumer`      | snapshots, origem e reconciliação           | leitura de dados autorizada          | envio ao cliente                      |
| `auditoria`     | eventos sanitizados e correlação            | consulta operacional                 | valor de segredo e PII desnecessária  |

## Direção de dependências

```text
renderer -> preload -> application -> ports
                                      ^
domains ------------------------------|
infrastructure -> ports
```

- Domínios não importam Electron, React, Firebird, SDK de IA, WhatsApp ou Google Drive.
- `application` coordena casos de uso e transações; não implementa detalhes de provedor.
- `infrastructure` implementa ports e traduz falhas externas para erros classificados.
- `preload` expõe somente comandos e consultas tipados; nunca segredo ou acesso genérico.
- `renderer` recebe DTOs sanitizados e não decide política de envio.

## Ports candidatos

Os nomes abaixo são portas aprovadas para detalhamento em contratos versionados:

- `CanalMensageria`: receber/enviar mensagem e consultar estado do canal.
- `FonteConsumer`: produzir snapshot versionado e relatório de qualidade.
- `ProvedorIa`: gerar saída estruturada sob política e orçamento.
- `RepositorioOperacional`: persistir estado local transacional.
- `CofreSegredos`: resolver, rotacionar e revogar referências protegidas.
- `Relogio`, `Idempotencia` e `Auditoria`: abstrações transversais determinísticas.

## Regras de isolamento

1. `campanha` chama `consentimento` antes de enfileirar qualquer saída.
2. `atendimento` consulta `catalogo` e `cobranca` apenas por casos de uso autorizados.
3. `ia-governada` nunca chama repositories ou adapters diretamente.
4. `consumer` importa/normaliza dados; não altera regras de cobrança nem dispara campanha.
5. `retencao` produz oportunidades; somente `consentimento` pode autorizar contato.
6. `auditoria` recebe eventos sanitizados e não vira canal de armazenamento de segredos.
7. Um adapter pode ser substituído sem alterar entidades, casos de uso ou telas.
8. `cobranca` pode produzir uma solicitação unitária após confirmação humana; não acessa adapter,
   não aprova lote e não decide retry.

## Decisões aplicadas

- D-01 foi aceita: `instalacao` mantém configurações por loja e um contexto operacional ativo.
- D-02 aceita automação web atrás de `CanalMensageria` no MVP.
- D-03 aceita `FonteConsumer` por pasta pública configurável e intervalo padrão de 30 minutos.
- D-04 define a autoridade de `consentimento` e estados de reentrada.
- D-05 confirma `ProvedorIa` BYOK/local-híbrido; D-10 define `CofreSegredos` local.
- D-09 aceita fluxo assistido e saldo informativo sem cálculo novo.
- ADR-0015 mantém menu e ferramentas no domínio/aplicação e providers na infraestrutura.

## Próximo uso

Revisar os limites, transformar ports em contratos versionados e criar testes de arquitetura.
