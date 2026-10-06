# ADR-0013 — Backup de Segredos e Sessão

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28
- **Decisor:** proprietário do projeto
- **Códice:** §14, §16, §30, §38, §73, §98, §103

## Context

O cliente precisa configurar chaves de IA, caminhos de backup, credenciais de provedores e sessão
do WhatsApp pelo front-end. Esses valores não podem aparecer em Git, logs, diagnósticos ou backup
comum. A perda do dispositivo deve ter recuperação controlada, sem transformar o backup em cópia
de segredos reutilizáveis.

## Problem

Quais dados podem ser copiados, como os segredos são protegidos e como uma instalação é recuperada
ou revogada após perda do dispositivo?

## Options

- **A — Backup completo local:** exporta configuração e segredos protegidos por senha do cliente.
- **B — Segredos nunca exportados:** somente configuração não sensível é restaurável; segredos são
  redigitados e sessões são revogadas.
- **C — Cofre externo:** segredos ficam em um provedor externo e o vHUB guarda apenas referências.
- **D — Backup híbrido:** configuração é exportável; segredos usam cofre local protegido e fluxo
  explícito de recuperação/rotação.

## Evaluation

| Critério               | A     | B     | C     | D     |
| ---------------------- | ----- | ----- | ----- | ----- |
| Operação offline       | Alta  | Alta  | Baixa | Alta  |
| Risco de vazamento     | Alto  | Baixo | Médio | Baixo |
| Recuperação do cliente | Alta  | Baixa | Média | Alta  |
| Complexidade           | Média | Baixa | Alta  | Alta  |
| Revogação e rotação    | Média | Alta  | Alta  | Alta  |

## Decision

Adotar **D**, com separação entre configuração e segredo,
criptografia em repouso, redaction de logs, rotação, revogação por instalação e reautenticação para
exportar. A sessão do WhatsApp deve ser tratada como segredo revogável; não deve ser incluída em
diagnóstico automático.

### Mecanismos propostos

1. **Recuperação local automática:** base operacional e configuração ficam em cópias separadas,
   protegidas e vinculadas ao perfil Windows. Servem para update, queda ou corrupção no mesmo
   computador e não são portáteis.
2. **Exportação portátil manual:** arquivo versionado, com checksum e senha definida no momento da
   exportação. Contém somente configuração não sensível; não contém clientes, mensagens, chave de
   IA, credencial do Drive, cookies, tokens ou sessão do WhatsApp.
3. **Reconexão de canais:** após troca de computador ou perda da sessão, a loja informa segredos
   novamente e conecta o WhatsApp por QR. A reconexão não retoma fila automaticamente.

O cofre local deve usar o mecanismo protegido do sistema operacional através do `safeStorage` do
Electron. Se a proteção não estiver disponível, o produto não persiste nova credencial em claro e
solicita reautenticação.

Em 2026-10-05, o proprietário autorizou credencial Firebird principal com fallback por loja enquanto
uma credencial específica não for fornecida. O vHUB não incorpora o valor padrão no executável: o
operador o registra explicitamente no cofre local protegido. Em cada operação isolada, a principal é
tentada antes da fallback; ambos os valores existem somente no ambiente do subprocesso e não entram em
logs, IPC de leitura, diagnóstico ou exportação.

### Conteúdo por artefato

| Artefato                   | Permitido                                         | Proibido                                  |
| -------------------------- | ------------------------------------------------- | ----------------------------------------- |
| backup operacional local   | base cifrada, schema, manifesto e checksum        | segredo em claro e sessão exportável      |
| backup de configuração     | lojas, tema, caminhos e parâmetros não secretos   | PII, mensagens, tokens e cookies          |
| exportação portátil manual | configuração não sensível e versão                | base de clientes, credenciais e sessão    |
| diagnóstico de suporte     | versão, capacidades, métricas e erros sanitizados | QR, conteúdo integral, token e perfil web |

Backups não usam a pasta pública que recebe o Consumer. Cada criação valida leitura e checksum; a
restauração acontece primeiro em área temporária e mantém a instalação atual se qualquer validação
falhar.

## Consequences

Será necessário definir um mecanismo de proteção local, recuperação assistida, invalidação de
dispositivo e testes de restauração. O produto deve mostrar ao cliente o que será exportado antes
de gerar qualquer arquivo.

## Rejected Alternatives

**A — backup completo portátil** foi rejeitada porque tornaria sessão e credenciais reutilizáveis
fora do computador. **C — cofre externo obrigatório** foi rejeitada por criar dependência de rede.
**B** foi incorporada à exportação portátil, que nunca inclui segredos.

## Migration Impact

Valores existentes no legado devem ser detectados sem serem impressos. A migração deve exigir
redigitação ou importação explícita em cofre, com registro de origem e rotação recomendada.

## Referências

- [Electron `safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage)
- [ANPD — segurança da informação para agentes de pequeno porte](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte)

## Future Revisit Conditions

Reabrir se o provedor de WhatsApp alterar o formato de sessão, se o cofre escolhido deixar de ser
suportado ou se houver incidente envolvendo segredo exportado.
