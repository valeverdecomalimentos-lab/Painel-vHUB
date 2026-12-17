# ADR-0034 — Atualização automática Consumer, endereço e rascunho impresso

- **Status:** aceito
- **Data:** 2026-10-19
- **Decisor:** proprietário, nesta sessão
- **Donos:** Fonte Consumer e Pedidos assistidos
- **Complementa:** ADRs 0021, 0030, 0031 e 0032

## Contexto

O proprietário já informou a pasta do Google Drive e as credenciais Firebird por loja. Precisa que
o vHUB tente atualizar a projeção ao abrir, para usar os dados mais recentes de endereço e da consulta
financeira. Também pediu diminuir atrito da operação: imprimir rascunho com conteúdo e confirmar
cancelamento/conclusão por botão, sem caixas de seleção repetidas.

## Opções avaliadas

| Critério    | Atualização manual             | Atualizar na abertura com dados salvos | Firebird de produção em tempo real |
| ----------- | ------------------------------ | -------------------------------------- | ---------------------------------- |
| Atualidade  | depende de ação da equipe      | tenta atualizar a cada abertura        | poderia ser imediata               |
| Segurança   | já validada                    | mantém backup, hash e cofre local      | amplia acesso à produção           |
| Recuperação | operador decide quando repetir | falha conserva última projeção fechada | exige novo protocolo de conexão    |
| Operação    | pode ficar desatualizada       | sem pedir configuração novamente       | maior dependência da rede/PDV      |

## Decisão

O ADR-0041 substitui somente a exigência de credencial salva e a vedação da tentativa padrão na
restauração isolada. As demais regras desta decisão continuam válidas.

Na abertura, o vHUB tenta baixar, validar, restaurar isoladamente, extrair e projetar o backup da
loja ativa quando houver pasta Drive salva. O ADR-0041 permite a credencial padrão pública somente
na cópia temporária; credenciais personalizadas ficam no `safeStorage` do Windows. Não há registro
de senha em log nem retorno pela interface. Sem pasta, não há importação. Erro, troca da loja
ativa ou arquivo inválido preservam o último snapshot fechado e geram aviso sem detalhes sensíveis.
Não há conexão, escuta ou gravação no Firebird de produção.

O endereço de entrega é buscado somente após o telefone verificado da conversa. Entre registros
Consumer ativos desse telefone, usa-se o cadastro com `DATAINSERT` mais recente e comprovadamente
único, ignorando excluídos; ausência, data inválida ou empate continuam pedindo endereço ou atendente.
Nome, código ou endereço digitados pelo cliente não servem para localizar outro cadastro. O endereço
escolhido é mostrado no resumo e permanece sujeito aos gates de origem, sessão e revisão.

Rascunho com conteúdo pode ser pré-visualizado e impresso por ação manual direta. A via traz
`RASCUNHO` e pendências visíveis; não aprova, não pausa conversa, não envia WhatsApp e não inicia
preparo automaticamente. Pedido aprovado continua imprimível como comanda. Cancelar ou concluir abre
um segundo botão explícito de confirmação, sem checkbox e sem retomar o bot; retomada individual
continua sendo ação própria e auditada.

## Consequências e alternativas rejeitadas

O backup pode atualizar ao abrir sem reconfigurar a loja, mas a operação depende de a cópia válida e
as ferramentas locais estarem disponíveis. A atualização automática não torna uma origem vencida
válida, não libera consulta financeira por si só e não reconcilia valores reais.

Foi rejeitada a consulta por nome/ID fornecido na conversa, pois poderia expor endereço de outra
pessoa. Foi rejeitado imprimir, preparar, cancelar ou retomar bot automaticamente: essas ações têm
efeito operacional e continuam humanas. Foi rejeitado remover a confirmação de edição humana, que
altera dados do pedido e não faz parte da impressão ou do encerramento solicitados.

## Migração e reavaliação

Não há migration destrutiva nem regravação de snapshots, pedidos ou credenciais. Configurações e
credenciais existentes passam a ser reutilizadas na próxima abertura. Reavaliar se houver autenticação
privada do Drive, execução com aplicativo fechado, acesso ao Firebird de produção ou política de
retomada automática do bot.
