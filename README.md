# Painel vHUB

Plataforma desktop Windows para cobrança, importação de backups Consumer/Firebird e
automação de WhatsApp.

> **Fase atual: implementação incremental.** Domínio puro, contratos e fakes estão autorizados;
> integrações reais permanecem atrás de testes e gates operacionais.

Para testar o aplicativo empacotado com duas contas próprias, siga o
[roteiro do piloto WhatsApp](docs/operations/piloto-whatsapp-dois-celulares.md).
O piloto permite conexão e envio manual; atendimento automático e importação Consumer ainda estão
em implementação. Consulte a [prontidão real](docs/ai/READINESS-MATRIX.md) antes de substituir o legado.

## Governança

| Documento                                                            | Papel                                         |
| -------------------------------------------------------------------- | --------------------------------------------- |
| [`arc.md`](arc.md)                                                   | **Códice Arquitetural** — a lei do projeto    |
| [`CLAUDE.md`](CLAUDE.md)                                             | Protocolo operacional para agentes e humanos  |
| [`docs/README.md`](docs/README.md)                                   | Mapa da documentação e propriedade da verdade |
| [`docs/ai/PROJECT-CONTEXT.md`](docs/ai/PROJECT-CONTEXT.md)           | Entrada rápida para qualquer IA ou agente     |
| [`docs/mcp/08-MCP-ARCHITECTURE.md`](docs/mcp/08-MCP-ARCHITECTURE.md) | Ferramentas MCP: adotadas e rejeitadas        |
| [`docs/decisions/`](docs/decisions/)                                 | ADRs                                          |

## Stack

Electron 43 · TypeScript strict · React 19 · Tailwind v4 · shadcn/ui · Zod · pino
· Vitest · Playwright · electron-vite · electron-builder

Justificativas em [ADR-0001](docs/decisions/0001-desktop-runtime.md),
[ADR-0003](docs/decisions/0003-renderer-stack.md) e
[ADR-0004](docs/decisions/0004-toolchain-and-quality-gates.md).

## Setup

Requisitos: **Node 24+**, Git, e — para as ferramentas de agente — `uv` (Python).

```bash
npm ci
npm run verify     # roda o pipeline de qualidade inteiro localmente
npm run dev        # inicia o app em modo desenvolvimento
```

## Arquitetura em uma imagem (§57)

```
renderer   preload            main
     \        |               /
      \       |    infrastructure
       \      |     /       |
        \     |    /   application
         \    |   /       /
            contracts    /
                |       /
             domains
                |
              shared
```

A direção de dependência é **verificada por máquina**: `npm run arch:check`.
Violação reprova o build.

## Comandos

| Comando              | O que faz                                                    |
| -------------------- | ------------------------------------------------------------ |
| `npm run dev`        | App em desenvolvimento                                       |
| `npm run verify`     | format + lint + typecheck + arquitetura + dead code + testes |
| `npm run arch:check` | Barreiras arquiteturais (§10)                                |
| `npm run arch:graph` | Gera o grafo de dependências (§62)                           |
| `npm run test`       | Vitest                                                       |
| `npm run test:e2e`   | Compila o bundle atual e executa Playwright no Electron      |
| `npm run dist`       | Build + installer NSIS                                       |

## Legado

O sistema em produção vive em
[`Bot-cobrancas`](https://github.com/valeverdecomalimentos-lab/Bot-cobrancas) e é tratado
como **Sistema Legado Vivo — somente leitura** (§4). Ele é fonte de regras de negócio e
evidência operacional, e continua servindo produção durante toda a migração (§83).
