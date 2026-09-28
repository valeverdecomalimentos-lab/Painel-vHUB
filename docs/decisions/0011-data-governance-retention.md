# ADR-0011 — Governança, Retenção e Exclusão de Dados

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28
- **Decisor:** proprietário do projeto
- **Códice:** §14, §16, §30, §38, §73, §98, §103

## Context

O vHUB poderá tratar contatos, histórico de compras, cobranças, mensagens, consentimentos,
credenciais e registros de auditoria. O legado não define uma política verificável de retenção,
exportação, exclusão ou restauração. A decisão precisa separar dados operacionais, segredos e
evidências de auditoria, sem apagar dados por falha de licença ou indisponibilidade temporária.

## Problem

Como governar ciclo de vida, acesso, exportação, exclusão e restauração sem perder rastreabilidade
nem manter dados pessoais além do necessário?

## Options

- **A — Retenção fixa local:** cada categoria tem prazo configurado na instalação.
- **B — Retenção gerenciada pelo vHUB:** políticas centralizadas e execução por serviço remoto.
- **C — Política híbrida:** regras locais auditáveis, limites mínimos do produto e revisão do titular.
- **D — Preservação integral:** manter tudo indefinidamente para facilitar suporte e auditoria.

## Evaluation

| Critério                    | A     | B     | C     | D     |
| --------------------------- | ----- | ----- | ----- | ----- |
| Operação offline            | Alta  | Baixa | Alta  | Alta  |
| Controle comercial          | Médio | Alto  | Alto  | Baixo |
| Risco de retenção excessiva | Médio | Baixo | Baixo | Alto  |
| Complexidade                | Baixa | Alta  | Média | Baixa |
| Auditoria e restauração     | Média | Alta  | Alta  | Alta  |

## Decision

Adotar **C**, com políticas por categoria, exportação explícita,
exclusão com confirmação e trilha de auditoria não sensível. Segredos devem ser revogados ou
substituídos, não exportados em claro. Restauração deve preservar a versão e origem do backup.

### Prazos técnicos propostos

Os valores são defaults configuráveis para o MVP:

| Classe de dado                  | Default proposto                                  |
| ------------------------------- | ------------------------------------------------- |
| snapshot bruto do Consumer      | último válido e anterior íntegro, por até 7 dias  |
| histórico normalizado de compra | janela móvel de 13 meses                          |
| contexto derivado para IA       | recalcular; histórico operacional por até 30 dias |
| conteúdo de mensagem            | 180 dias                                          |
| auditoria operacional           | 12 meses, sem texto ou telefone desnecessário     |
| consentimento e supressão       | enquanto a preferência estiver ativa              |
| registro formal de incidente    | 5 anos                                            |
| backup da base operacional      | 14 pontos diários, configurável entre 7 e 30      |

Após 13 meses, análises históricas podem conservar somente agregados irreversivelmente anonimizados.
Qualquer retenção maior exige finalidade e justificativa registradas pela loja. Prazo fiscal,
contábil ou financeiro não será inferido pelo produto e depende da validação responsável da loja.

### Exclusão, restauração e reimportação

1. A loja decide sobre os dados da própria operação; suporte vHUB usa acesso temporário, explícito e
   auditado quando necessário.
2. Exclusão cria uma marca mínima de supressão não promocional para impedir reentrada silenciosa por
   novo snapshot, sem conservar o perfil excluído.
3. Backup expirado é removido pelo mesmo job auditável que aplica retenção à base principal.
4. Restauração ocorre em cópia temporária, valida schema e checksum e não reativa fila,
   consentimento ou autorização de cobrança.
5. Exportação informa categorias, período e finalidade antes de gerar o arquivo.

## Consequences

Será necessário classificar dados, registrar finalidade, aplicar autorização por função, auditar
exportações/exclusões e testar restauração. A exclusão pode exigir retenção mínima de evidência
técnica não identificável; os prazos e responsáveis ainda precisam ser definidos pelo proprietário.

## Rejected Alternatives

**D — preservação integral** foi rejeitada por acumular dados sem necessidade. **B — governança
centralizada** foi rejeitada porque o produto precisa operar localmente. **A** foi incorporada à
política híbrida, com limites e auditoria do produto.

## Migration Impact

Importações do Consumer devem registrar origem e data. Dados sem finalidade ou consentimento
conhecidos entram em estado de revisão, não em campanhas automáticas.

## Referências

- [LGPD — Lei nº 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm)
- [ANPD — segurança da informação para agentes de pequeno porte](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte)

## Future Revisit Conditions

Reabrir se houver nova categoria de dado sensível, exigência contratual/regulatória, incidente de
privacidade ou mudança no provedor de backup.
