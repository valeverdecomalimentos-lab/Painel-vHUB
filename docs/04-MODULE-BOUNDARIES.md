# Fronteiras de Módulos — Painel vHUB (rascunho para revisão)

- **Status:** Rascunho não normativo
- **Data:** 2026-09-25
- **Pré-condição:** modelo de domínio e D-01 a D-10 ainda aguardam revisão
- **Regra:** não criar pastas, contratos ou imports de domínio com base apenas neste rascunho

## Objetivo

Definir limites de responsabilidade para permitir crescimento modular, adapters substituíveis e
isolamento entre cobrança, campanhas, atendimento, Consumer e licenciamento.

## Módulos e donos

| Módulo          | Dono de estado                           | Expõe                                | Não conhece                           |
| --------------- | ---------------------------------------- | ------------------------------------ | ------------------------------------- |
| `instalacao`    | contexto ativo e configuração versionada | contexto, políticas e versão         | detalhes de canal e banco externo     |
| `identidade`    | perfil da loja e ativos de marca         | identidade validada e fallback       | cobrança e sessão WhatsApp            |
| `cliente`       | contato e vínculo mínimo                 | busca normalizada e preferências     | credenciais e prompt de IA            |
| `consentimento` | finalidades, supressões e evidências     | decisão determinística de envio      | preço e regras de segmentação         |
| `cobranca`      | títulos e estados financeiros importados | consulta autorizada e evidência      | transporte WhatsApp e provedor de IA  |
| `catalogo`      | produtos e cardápio publicado            | disponibilidade versionada           | política de campanha                  |
| `campanha`      | segmentos, agenda, fila e idempotência   | comando de envio autorizado          | segredo do canal e cálculo financeiro |
| `atendimento`   | conversa, intenção e handoff             | resposta, encaminhamento e histórico | implementação do modelo de IA         |
| `ia-governada`  | política de contexto e ferramentas       | decisão estruturada ou fallback      | acesso direto a banco e segredo       |
| `consumer`      | snapshots, origem e reconciliação        | leitura de dados autorizada          | envio ao cliente                      |
| `licenciamento` | entitlement e ativação                   | estado comercial da instalação       | cliente ativo da loja                 |
| `auditoria`     | eventos sanitizados e correlação         | consulta operacional                 | valor de segredo e PII desnecessária  |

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

Os nomes abaixo são hipóteses para revisão, não contratos aprovados:

- `CanalMensageria`: receber/enviar mensagem e consultar estado do canal.
- `FonteConsumer`: produzir snapshot versionado e relatório de qualidade.
- `ProvedorIa`: gerar saída estruturada sob política e orçamento.
- `RepositorioOperacional`: persistir estado local transacional.
- `CofreSegredos`: resolver, rotacionar e revogar referências protegidas.
- `ServicoLicenca`: validar entitlement, grace period e limites.
- `Relogio`, `Idempotencia` e `Auditoria`: abstrações transversais determinísticas.

## Regras de isolamento

1. `campanha` chama `consentimento` antes de enfileirar qualquer saída.
2. `atendimento` consulta `catalogo` e `cobranca` apenas por casos de uso autorizados.
3. `ia-governada` nunca chama repositories ou adapters diretamente.
4. `consumer` importa/normaliza dados; não altera regras de cobrança nem dispara campanha.
5. `licenciamento` pode impedir operação comercial, mas não apaga dados nem altera consentimento.
6. `auditoria` recebe eventos sanitizados e não vira canal de armazenamento de segredos.
7. Um adapter pode ser substituído sem alterar entidades, casos de uso ou telas.

## Pontos bloqueados

- D-01 pode alterar o escopo de `instalacao` e todas as chaves de isolamento.
- D-02 define quais implementações de `CanalMensageria` serão permitidas no MVP.
- D-03 define o contrato de `FonteConsumer` e a frequência de snapshot.
- D-04 define a autoridade de `consentimento` e estados de reentrada.
- D-05 e D-10 definem `ProvedorIa` e `CofreSegredos`.
- D-09 bloqueia qualquer contrato normativo de `cobranca`.

## Próximo uso

Após as decisões, revisar os limites, transformar ports em contratos versionados e criar testes de
arquitetura. Até lá, este documento permanece orientação de revisão.
