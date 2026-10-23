# ADR-0031 — Cadastro ativo mais recente no financeiro

- **Status:** aceito
- **Data:** 2026-10-16
- **Decisor:** proprietário
- **Complementa:** ADRs 0015 e 0030, somente na seleção de cadastro financeiro
- **Donos:** Atendimento personalizado e Fonte Consumer

## Context

O ensaio de consulta encontrou telefone verificado presente em dois cadastros ativos, mesmo com
origem vigente. O proprietário determinou ignorar clientes excluídos e, havendo duplicidade ativa,
usar o cadastro mais recente. O extrator do legado, somente leitura, identifica `DATAINSERT` como
`criadoEm`; esse é o dado de criação utilizado, sem inferência pelo código do cliente.

## Problem

Resolver a duplicidade conforme a política autorizada sem reunir contas, escolher por nome ou
confundir criação do cadastro com atualização do saldo ou do backup.

## Options

1. Bloquear toda duplicidade e exigir vínculo manual permanente.
2. Escolher o cadastro ativo com criação comprovadamente mais recente.
3. Escolher maior código, última compra ou última alteração.
4. Somar os dados de todos os cadastros encontrados.

## Evaluation matrix

| Critério               | Bloqueio/manual            | Criação comprovada                           | Código/atividade      | União de contas                  |
| ---------------------- | -------------------------- | -------------------------------------------- | --------------------- | -------------------------------- |
| Custo                  | alto por exceção           | baixo após importação                        | baixo                 | alto para conferir               |
| Risco                  | indisponibilidade          | política pode selecionar cadastro inesperado | seleção sem evidência | exposição cruzada                |
| Complexidade           | exige gestão de vínculos   | seleção pura e campo importado               | baixa                 | alta                             |
| Performance            | consulta local             | consulta local linear                        | consulta local        | múltiplas agregações             |
| Segurança              | bloqueio conservador       | falha fechada sem data ou desempate          | insuficiente          | insuficiente                     |
| Manutenibilidade       | vínculo precisa revisão    | regra isolada e testável                     | heurística frágil     | reconciliação contínua           |
| Migração               | novo fluxo de operação     | complemento aditivo                          | sem prova semântica   | muda significado financeiro      |
| Compatibilidade futura | exige decisões por contato | depende de DATAINSERT                        | depende de convenções | depende de equivalência contábil |

## Decision

Adotar a opção 2 somente para consultas financeiras pelo telefone verificado da conversa e da loja.
Filtrar primeiro `DATADELETE` e nomes que contenham `EXCLUIDO`, sem distinção de caixa ou acentos.
Uma correspondência ativa mantém o comportamento anterior. Havendo várias, todas precisam ter
`DATAINSERT` válido, positivo e não posterior à origem do snapshot. Selecionar somente o maior
instante único. Data ausente, inválida, futura ou empate no maior instante mantém o bloqueio.
Datas sem fuso seguem a convenção operacional de São Paulo (-03:00).

Não usar código, nome, última compra ou atualização para desempatar. Não mesclar saldos ou compras.
Nome administrativo e endereço de pedido conservam a exigência anterior de correspondência única.
Os gates de habilitação, origem, loja, telefone, lista, sessão e geração permanecem obrigatórios.
Mudança de cliente ou snapshot invalida a seleção de compra anterior.

## Consequences

Duplicidades com criação comprovada passam a responder conforme a política expressa do proprietário.
O cadastro mais recente pode ter nome diferente do esperado ou menos compras; valores de cadastros
anteriores não são herdados. Recência é uma política de seleção, não prova independente de titularidade.
Empates e dados incompletos ainda exigem conferência humana.

`DATAINSERT` passa a ser coluna obrigatória no schema de origem de CONTATOS. Variantes do Consumer
sem essa coluna falham na validação antes da extração dos grupos; não alegar compatibilidade com
essas variantes. Isso amplia o contrato de origem e exige revisão se outra versão não o cumprir.

## Rejected Alternatives

- Bloqueio permanente/manual: não atende à política solicitada; permanece fallback sem evidência.
- Maior código, nome, atividade ou alteração: não comprovam criação mais recente.
- União de contas: modifica o significado do saldo e pode revelar dados de outro cadastro.
- Renovar origem ao complementar criação: confunde metadado de identidade com atualização financeira.

## Migration Impact

`ClienteConsumer.criadoEm` é opcional para dados e fakes existentes. A extração nova inclui DATAINSERT
ao final dos campos de CONTATOS, preservando aliases anteriores. Reimportar o mesmo checksum pode
complementar somente campos de contato antes ausentes pelo sidecar existente, com mesmos IDs e
quantidade. Valores já confirmados não podem mudar. Snapshot, origem, importação e dados financeiros
permanecem intactos; não renovar validade. Sem alterar Consumer de produção, IPC, credenciais,
campanhas ou política de envio. A verificação local não envia mensagens.

## Future Revisit Conditions

- DATAINSERT ausente, significado diferente ou outro fuso na origem;
- cadastro escolhido contrariar a regra de negócio pretendida;
- empates frequentes ou necessidade de vínculo manual explícito;
- nova exigência de autenticação ou compartilhamento familiar de telefone.
