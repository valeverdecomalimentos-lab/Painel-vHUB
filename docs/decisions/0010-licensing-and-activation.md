# ADR-0010 — Licenciamento, Ativação e Funcionamento Offline

- **Status:** Aceito
- **Data:** 2026-09-27
- **Decisores:** proprietário do projeto
- **Códice:** §14, §16, §30, §38, §73, §98, §103

## Context

O Painel vHUB será comercializado, distribuído e atualizado pela vHUB. O legado não possui licença,
ativação, entitlement, revogação, limite de instalação ou modo de recuperação comercial. A aplicação
precisa funcionar localmente, mas não pode transformar uma queda temporária de rede em perda imediata
de operação ou em cobrança indevida.

Publisher, assinatura, update e identidade de suporte permanecem da vHUB. A loja é cliente licenciada;
“cliente ativo” no Consumer não significa licença ativa do produto.

## Problem

Como ativar, renovar, limitar, transferir e revogar uma instalação sem bloquear operações locais
legítimas durante uma indisponibilidade de rede?

## Options

- **A — Licença perpétua local:** ativação offline por arquivo/certificado, sem renovação automática;
  atualizações podem exigir nova licença.
- **B — Assinatura online obrigatória:** o produto consulta o serviço regularmente e bloqueia funções
  licenciadas após expiração ou revogação.
- **C — Entitlement assinado com tolerância offline:** ativação online gera uma autorização assinada,
  com expiração, escopo, grace period e renovação; o cliente opera localmente dentro da política.
- **D — Chave manual de suporte:** a vHUB emite códigos para ativação, extensão, emergência e
  transferência, com processo humano controlado.

## Evaluation

| Critério                    | A — perpétua | B — online      | C — entitlement | D — manual |
| --------------------------- | ------------ | --------------- | --------------- | ---------- |
| Operação sem rede           | forte        | fraca           | configurável    | forte      |
| Controle comercial          | fraco        | forte           | forte           | médio      |
| Complexidade de suporte     | baixa        | alta            | média           | alta       |
| Recuperação de dispositivo  | difícil      | média           | configurável    | manual     |
| Revogação                   | fraca        | forte           | forte           | manual     |
| Experiência de onboarding   | simples      | depende de rede | média           | fraca      |
| Fraude/compartilhamento     | maior        | menor           | controlável     | médio      |
| Dependência de serviço vHUB | baixa        | alta            | média           | média      |

## Decision

Distribuir o produto como licença vitalícia para clientes pagantes, sem ativação em runtime,
renovação, entitlement, grace period, consulta online, bloqueio remoto ou limitação técnica de uso.
O controle comercial ocorre fora do aplicativo e não pode bloquear dados, exportação, recuperação ou
operações locais.

## Consequences

Se C for aceita:

- a vHUB precisa de serviço de entitlement, chaves de assinatura protegidas e rotação planejada;
- o produto precisa de relógio confiável, tratamento de alteração de relógio e estado de renovação;
- update e licença devem ser verificações separadas;
- revogar não pode apagar dados nem destruir a capacidade de diagnóstico;
- suporte precisa transferir instalação sem duplicar entitlement ativo;
- o grace period deve ser visível e auditável, sem mensagens ambíguas para o cliente.

Se B for aceita, uma falha de rede pode afetar operação e suporte; isso exige fallback e comunicação
comercial claros. Se A for aceita, revogação, fraude e evolução de planos ficam mais difíceis. Se D
for aceita como mecanismo principal, o custo operacional e o risco de erro humano aumentam.

## Rejected Alternatives

As opções B, C e D são rejeitadas: não haverá assinatura, entitlement nem ativação manual. A licença
não deve ser implementada como segredo fixo no código, texto em configuração ou bloqueio que apaga
dados do cliente.

## Migration Impact

O legado não tem estado de licença para migrar. O MVP precisa somente de instalação identificável,
estado local versionado, exportação de diagnóstico sanitizada e suporte de transferência operacional.

## Future Revisit Conditions

Reabrir este ADR se ocorrer qualquer uma destas condições:

1. o plano comercial mudar de assinatura para licença perpétua ou uso incluído;
2. a operação offline necessária superar o grace period aprovado;
3. fraude, compartilhamento ou transferência exigirem hardware/account binding diferente;
4. o serviço de entitlement ficar indisponível além do limite operacional;
5. a vHUB adicionar múltiplas lojas ou dispositivos ao mesmo plano.
