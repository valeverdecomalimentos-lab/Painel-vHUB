# ADR-0012 — Marca vHUB e Personalização da Loja

- **Status:** Aceito
- **Data:** 2026-09-27
- **Decisores:** proprietário do projeto
- **Códice:** §14, §16, §30, §38, §73, §103

## Context

O vHUB é o produto comercial; Vale Verde é somente a referência do legado. Cada instalação precisa
permitir nome operacional, logotipo, cores, textos e cardápio configuráveis, sem fork do código.
Em 2026-09-30, o proprietário confirmou `build/icon.ico` como o ícone oficial Void e autorizou seu
uso. Como o contêiner ICO tem 32×32, o empacotador usa a fonte `build/icon.png` (377×377) do mesmo
ativo, preservando o desenho e gerando o ícone Windows compatível.

O ICO oficial é o favicon do renderer. A janela Electron usa o PNG em alta resolução; no pacote,
esse ativo acompanha o renderer. O executável Windows continua usando `build/icon.png` como fonte
para o electron-builder gerar um ICO multirresolução. `release/.icon-ico` é cache de build, não
caminho de origem nem dependência de runtime.

## Problem

Quais elementos permanecem identificados como vHUB e quais podem ser personalizados pela loja?

## Options

- **A — Marca vHUB integral:** identidade fixa em toda a interface e comunicação.
- **B — White-label integral:** a loja substitui toda a identidade visível.
- **C — Marca híbrida:** publisher, assinatura, update e suporte identificam vHUB; a experiência
  operacional usa a marca da loja.

## Evaluation

| Critério                              | A     | B     | C     |
| ------------------------------------- | ----- | ----- | ----- |
| Clareza comercial                     | Alta  | Baixa | Alta  |
| Personalização                        | Baixa | Alta  | Alta  |
| Suporte e atualização                 | Alta  | Média | Alta  |
| Complexidade                          | Baixa | Média | Média |
| Risco de confusão de responsabilidade | Baixo | Alto  | Baixo |

## Decision

Adotar **C — marca híbrida** com presença mínima de vHUB: ícone do programa e créditos de rodapé.
A identidade operacional — nome, logo, cores, textos, imagens e cardápio — é configurável pela loja.
Vale Verde é apenas exemplo de configuração, nunca identidade fixa. A configuração deve ser validada,
versionada, exportável e separada de regras de negócio. Ativos ausentes usam fallback seguro; o
sistema não gera nem substitui o ícone oficial antes do recebimento de `Void-Cla`.

## Consequences

Será necessário um contrato de identidade por instalação, validação de assets, preview, fallback,
auditoria de alterações e limites para textos que possam induzir o cliente a erro.

## Rejected Alternatives

A marca vHUB integral e o white-label integral são rejeitados: o primeiro não oferece a
personalização escolhida; o segundo remove a identificação mínima de vHUB definida pelo proprietário.

## Migration Impact

O nome e os ativos do legado devem ser importados como configuração inicial, sem hardcode nos
domínios. A instalação deve funcionar com a marca padrão vHUB até a personalização.

## Future Revisit Conditions

Reabrir se houver mudança de modelo comercial, revenda com white-label integral ou exigência de
identificação adicional em distribuição e suporte.
