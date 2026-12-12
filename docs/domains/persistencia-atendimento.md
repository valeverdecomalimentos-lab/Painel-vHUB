# Persistência local do atendimento

O [ADR-0039](../decisions/0039-pedido-natural-incremental-e-pagamento-na-retirada.md) usa campos
opcionais no JSON validado: `quantidadePendente` sem itens, `enderecoPendente` local até 240 caracteres
e política `pagamentoNaRetirada` capturada nos novos QT. Mesma revisão, transação, histórico e
retenção do pedido, sem migração de registros anteriores. Quantidade é consumida ao selecionar
prato; número/bairro completam endereço parcial. Nenhum endereço parcial entra no contexto IA.
Endereço explícito completo remove apenas a origem cadastrada daquele pedido. Não altera Consumer.
Em retirada, pagamento pode continuar nulo na política nova; entrega e histórico mantêm seus gates.

- **Dono:** infraestrutura de atendimento
- **Código:** `src/infrastructure/persistencia/persistencia-atendimento-sqlite.ts`
- **Estado:** schema v2, executor unitário e retenção operacional implementados

## Propósito

O atendimento precisa sobreviver a reinício sem repetir uma resposta para o mesmo evento. A base local
SQLite persiste somente o estado operacional mínimo de conversa, preferências, eventos, processamentos
pendentes, pedidos/revisões/conclusões, associação observada de telefone, contadores de IA e mensagens já autorizadas para a outbox. Ela não
envia mensagens, não chama IA e não lê o Consumer.

## Garantias implementadas

Complemento do [ADR-0036](../decisions/0036-previa-recebida-producao-e-operacao-compacta.md):
`impressoes_pedidos` reserva a revisão e o JSON da comanda antes do efeito externo. Token único,
loja/pedido, estado e instante permitem distinguir sucesso, cancelamento e resultado indeterminado.
Reservas interrompidas viram indeterminadas na abertura, sem impressão ou aviso automático.
O snapshot reservado é reconferido: rascunho nunca inicia produção, mesmo com marca anterior de
recebimento. Edição humana retira o recebimento automático e exige o fluxo manual de aprovação,
preservando histórico e instante de produção já registrado.

`marcos_entradas_processadas` acompanha a maior sequência concluída por loja/contato. Reserva de
impressão compara esse marco com `chegadas_atendimento`; mensagem observada ainda na fila impede
imprimir uma versão anterior. Duplicata reconhecida também avança o marco, sem repetir resposta.
Marco órfão é removido junto da retenção das chegadas; snapshots de impressão são removidos com o
pedido, sem ampliar os prazos de conteúdo. Solicitação durante a impressão permanece separada do
snapshot já reservado.

Primeira impressão aceita de pedido recebido grava produção, revisão, histórico e outbox na mesma
transação. A chave de aviso combina loja/pedido; sessão e TTL de cinco minutos são reconferidos no
executor existente. Cancelamento, rascunho, reimpressão e resultado indeterminado não criam aviso.
Sem canal pronto, registra produção sem saída WhatsApp; a equipe informa o cliente manualmente.

| Regra                    | Implementação                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Deduplicação             | chave primária por `loja_id + correlacao` reservada antes da resposta                                       |
| Atomicidade              | evento, preferência, conversa, pedido, processamento, outbox e resultado confirmam ou revertem juntos       |
| Concorrência local       | transações `BEGIN IMMEDIATE` serializadas no processo                                                       |
| Reinício                 | saída `pendente` ou `enviando` preexistente vira `indeterminada`, sem reenvio silencioso                    |
| Integridade na abertura  | `quick_check`, tabelas, colunas, chaves, `NOT NULL`, defaults e índices são validados                       |
| Idempotência de saída    | `idempotencia` combina loja, correlação e finalidade na outbox                                              |
| Configuração             | gravação posterior entra na mesma fila local e nunca na transação assíncrona alheia                         |
| Atendimento após opt-out | preferência bloqueia proatividade futura, não a conversa iniciada pelo contato                              |
| Reserva de saída         | uma transação muda `pendente` para `enviando`; concorrentes não recebem a mesma mensagem                    |
| Comprovante              | resultado e identificador externo opcional são persistidos sem alegar entrega ao destinatário               |
| Consistência             | colunas indexadas e envelope JSON devem representar a mesma loja, contato, origem e finalidade              |
| Retenção                 | mensagem usa 180 dias; auditoria usa 12 meses; prazos configuráveis preservam preferências                  |
| Privacidade atual        | não guarda QR, segredo de sessão, chave ou prompt; identificador opaco de canal protege saídas com endereço |

O schema rejeita abertura por versão mais nova, em vez de tentar downgrade. Uma migration futura deve
ser aditiva, possuir teste de reinício e preservar o último banco íntegro.

## Fluxo transacional

### Limite do contexto e falha de reversão — fundação V2

O contexto `TransacaoAtendimento` entregue por `PersistenciaAtendimentoSqlite.executar` só pode
ser utilizado durante o callback. O executor o encerra em `finally`, após commit ou tentativa
de rollback. Leitura e escrita posteriores falham antes de acessar a conexão, inclusive quando
o callback guarda um método com `bind` e tenta usá-lo durante outra transação.

O núcleo verifica `isOpen` e `isTransaction` antes da reversão. Ausência de transação após uma
reversão automática não é falha. Se a reversão não puder ser concluída, a instância marca a
conexão como comprometida e bloqueia as próximas operações da fila, incluindo as já enfileiradas.
`executar` conserva o código de erro e retorna `recuperavel: false`; os demais métodos rejeitam
com mensagem sanitizada. A recuperação exige fechar e reabrir a base; não há reconexão automática.
Não expor o erro bruto do banco, que pode conter dados privados.

Regressões cobrem commit, rollback, método retido, falha de commit com e sem transação ainda
aberta, reversão malsucedida, fila bloqueada e reabertura sem persistir o evento não confirmado.
O schema e as políticas de envio/financeiro não mudam neste incremento.

Essa proteção não constitui isolamento de código hostil nem sandbox de plugins. A fundação F2
estende a mesma marca de conexão comprometida aos adapters de continuidade, conversa, IA,
pausa humana, pedidos, perfil e produção. Falha de reversão em qualquer deles impede reutilizar
a conexão pelo núcleo ou por outro adapter; mensagens públicas permanecem sanitizadas.

`encerrar()` interrompe a admissão e drena o trabalho aceito antes de fechar. Chamadas repetidas
compartilham o encerramento. `fechar()` continua disponível quando o ciclo está ocioso e recusa
fechar durante operação ativa ou pendente. O teardown aguarda a drenagem. Callback sem término
ainda pode bloquear o gravador: timeout não cancela seu trabalho e não autoriza liberar a conexão.

O ciclo registra contadores, espera e execução sem conteúdo de pedidos. A admissão tem limite
explícito, incluindo operação ativa e pendentes; saturação recusa a entrada sem executar o callback.
O [ensaio de carga](../operations/carga-motor-sqlite.md) mede a primeira referência sintética.
Medição ponta a ponta e demais limites continuam na
[fundação V2](../../apiconsumer.md#0-fundação-v2-antes-da-ampliação-das-integrações).

```mermaid
sequenceDiagram
  participant Canal as Evento normalizado
  participant Banco as SQLite local
  participant Outbox as Outbox pendente

  Canal->>Banco: BEGIN IMMEDIATE + reservar loja/correlação
  alt evento repetido
    Banco-->>Canal: duplicado, sem saída
  else evento novo
    Banco->>Banco: preferência + conversa + processamento
    Banco->>Outbox: mensagem idempotente, se autorizada
    Banco->>Banco: concluir evento e COMMIT
    Banco-->>Canal: resultado persistido
  end
  Outbox-->>Canal: reservar uma saída pendente
  Canal->>Outbox: enviada, falha confirmada ou indeterminada
```

## Limites e próxima fatia

O [ADR-0042](../decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md) permite
vários pedidos recebidos de um contato, com somente um rascunho em montagem. O índice exclusivo
de rascunhos é criado antes da retirada da restrição antiga sobre rascunhos/recebidos. A leitura
prioriza o rascunho e depois o recebido mais recente. Reabertura preserva pedidos e revisões;
um novo pedido não cancela, aprova ou encerra o anterior implicitamente. Downgrade que exija a
restrição antiga pode falhar e precisa de ensaio em cópia antes de qualquer troca de versão.

`itemEmMontagem`, `tentativasSemAvanco` e `esclarecimentoPendente` são metadados opcionais do JSON validado. Ausência
preserva o significado anterior; não há reprocessamento de históricos. A reserva de impressão
automática reconfere perfil, destino e revisão na fila SQLite, e uma tentativa anterior impede
repetição automática. Auditoria distingue `automacao_local` de ações do funcionário.

O [ADR-0023](../decisions/0023-reinicio-menu-e-continuidade-ia.md) acrescenta ciclos, sequência de
chegada, esperas e auditoria mínima. MENU, retomada e Assumir invalidam pendentes reativas anteriores
na mesma transação, preservando preferências e resultados enviados/indeterminados. A chegada é
registrada antes da fila global; a marca do próprio MENU, não a de uma entrada posterior já
enfileirada, delimita o reinício. Pedido confirmado não é cancelado por MENU.

Espera guarda sessão e consumo único, não prompt. Reserva consome a ajuda antes da chamada;
falha/crash não a repete. Configuração, preferências, pedido, geração e chegada posterior são
reconferidos; assinatura de contexto na outbox permite repetir essa verificação até o envio.
Adapter reconfere após destinatário/mídia e antes do efeito WhatsApp. Respostas das
ferramentas e etapas do pedido não são substituídas pela continuidade.

Metadados novos usam prazo de auditoria. Sequência/ciclo antigo só são removidos sem eventos/saídas
ainda referenciados, impedindo revalidar saída velha. Não há ajuda acumulada após troca de sessão
ou atraso. Aprovação/edição e Assumir marcam estado humano; MENU explícito continua disponível.
Cotas compartilhadas sobrevivem ao menu. Tabelas/campos são aditivos, aceitando envelopes antigos.

O rascunho de pedido é contexto estruturado local, não conversa integral de IA. Usa janela de 30
dias; pedidos em revisão/aprovados/cancelados são conteúdo operacional de mensagem e usam 180 dias
configuráveis. Reservas de IA contam tentativas por pedido/dia, sobrevivem a reinício e retêm só
metadados por 30 dias; não armazenam prompts. Auditoria de revisão é separada das observações.
Eventos, processamentos e conversas usam 12 meses. Preferências não expiram com esses registros.
Limites, minimização e gates externos: [Pedidos assistidos](pedidos-assistidos.md).

## Gestão humana aditiva

O [ADR-0037](../decisions/0037-cozinha-apos-montagem-e-varias-quentinhas.md) acrescenta grupos de
consulta `cozinha` e `rascunhos` sem alterar estados salvos ou esquema. Cozinha seleciona recebidos/em
revisão e aprovados não encerrados; rascunhos exige itens ou lista de hortifruti. Filtros precedem
cursor e limite de cem registros. `todos`/`abertos` conservam semântica anterior. A retirada da linha
do tempo da interface não apaga revisões, motivos, auditoria ou a API de histórico.

Retomada do [ADR-0024](../decisions/0024-retomada-segura-rascunho-abandonado.md) usa tabela aditiva
`retomadas_rascunho`, com loja/contato, pedido/revisão e instante local. Não inclui texto, senha ou
prompt e não muda enum/JSON do pedido. FK/index por loja/pedido permitem cascata na retenção;
metadado usa 30 dias, sem ampliar os prazos existentes. MENU/Assumir removem escolha pendente.
Pedido/revisão divergente reapresenta decisão, nunca aplica resposta a outro rascunho. Alteração,
remoção da escolha, conversa e outbox confirmam/revertem juntos; reinício não reenvia mensagens.

O [ADR-0020](../decisions/0020-identificacao-e-gestao-humana-pedidos.md) acrescenta tabelas de histórico,
conclusão e telefone observado, sem reescrever Consumer ou alterar o enum do pedido. A conclusão
incrementa revisão e grava metadado/auditoria na mesma transação; não apaga o pedido. Filtro SQL
antecede o limite de 100, com cursor estável por instante/ID. Histórico retorna até 200 revisões.

Edição grava snapshot anterior/nova revisão, motivo, pausa humana e auditoria atomicamente.
Recusa envio em andamento; pendentes reativas viram `substituida_humano`, sem alterar confirmação de
preferência. Rollback restaura também a outbox. Conflito de pedido ativo não sobrescreve o outro.
Supressão persistida é preservada. Impressão é um efeito separado, bloqueado durante a edição via IPC.

Complemento do [ADR-0032](../decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md):
aprovar rascunho com conteúdo grava `liberadoManualmente: true`, mantendo campos pendentes, revisão,
histórico de operador, auditoria e pausa humana na mesma transação. Edição retira essa autorização;
pedido incompleto volta a rascunho. Campo JSON opcional, sem reescrita dos anteriores ou migration
destrutiva. Leitor antigo não suporta aprovados incompletos novos. Sem envio como efeito da liberação.

Complemento do ADR-0034: imprimir rascunho não cria revisão, alteração, pausa, retomada ou saída de
mensagem. O documento usa somente a revisão corrente, exige conteúdo e identifica a via como
rascunho. Cancelamento/conclusão continuam gravando a ação já existente; a remoção dos checkboxes
não altera CAS, auditoria, histórico ou a retomada individual.

Histórico e conclusão têm chave estrangeira por loja/pedido, com remoção em cascata somente na
retenção do pedido. Conteúdo/motivo não herdam os 12 meses da auditoria mínima. Associação de telefone
observada usa o prazo de conteúdo; ausência não autoriza inferir telefone de LID. O processo principal
consulta nomes Consumer separadamente; a associação jamais substitui verificação financeira fresca.

Complemento do ADR-0020 em 2026-10-12: revisão de cancelamento/conclusão aceita retomada opcional
confirmada. Reusa a lógica síncrona da retomada individual dentro da transação do pedido, sem
transações aninhadas. Pedido/histórico/conclusão, auditoria da retomada, conversa e pendentes
reativas confirmam ou revertem juntos. CAS de pausa e revisão, contato do pedido, outro pedido
aberto e envio em andamento são reconferidos; supressão nunca é removida. Preferências e suas
confirmações ficam intactas. Metadata mínima de pausa no retorno é indicação, não autorização.
Campos aditivos não exigem migration e não modificam registros anteriores. Impressão/aprovação
recusam o comando; não se cria mensagem na retomada nem reenvio de resultado indeterminado.

O executor atende respostas reativas, imagem/cardápio e montagem de pedido para a loja ativa. Não
varre a outbox, não envia campanha ou retenção, não faz retry e não executa cobrança. O financeiro
próprio usa a projeção vigente por telefone verificado, separado do provider de IA. Cobrança exige
confirmação humana individual em seu fluxo próprio. A impressão de pedido recebido pode originar
somente o aviso operacional único definido no ADR-0036; não autoriza campanha ou cobrança.

## Endereço e preferência de pagamento

O [ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md) acrescenta campos opcionais
no JSON do pedido/histórico, sem novas tabelas ou reescrita dos registros antigos. Pedido novo
inicia forma de pagamento nula e exige escolha; registro anterior ausente continua ausente.
Somente intenção PIX/débito/crédito/dinheiro, nunca recebimento/baixa financeira.

Endereço Consumer aplicado ao rascunho guarda validade e identificador opaco da sessão, não
material de autenticação. Revisão stale não aplica resultado preparado fora da transação.
Pedido/observações/endereço/forma/histórico seguem a retenção existente. Respostas que publicam
endereço cadastrado usam TTL e vínculo de sessão na outbox; aviso genérico sem endereço não
herda origem vencida. Falha preserva dados, pergunta endereço ou encaminha humano, sem retry.

## Tradução e pausa temporária

Complemento financeiro do [ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md):
tabela aditiva `listas_compras_atendimento` guarda somente IDs de cliente/snapshot/compras, validade
e sessão opaca. Chave loja/contato, FK da conversa com cascata e vínculo à última interação/geração
impedem reutilizar numeração após outra navegação ou intervenção humana. Sem valores ou itens.
Persistência usa schema runtime estrito, até dez IDs distintos, na transação de evento/conversa/outbox.
Falha após inserir o sidecar reverte tudo. Salvar conversa sem lista remove seleção. Reinício conserva
referência, mas sessão nova ou dados vencidos não autorizam detalhe; origem/cliente são reconferidos.

ADRs [0027](../decisions/0027-ia-tradutora-de-pedidos.md) e
[0028](../decisions/0028-pausa-por-mensagem-do-atendente.md): apresentação opcional da lista mora no
JSON do pedido/histórico com original intacto e mesma retenção. Validação pura impede mudar fatos,
cláusulas ou pontuação; configuração/revisão atuais são reconferidas antes de aplicar IA.
Pedido, apresentação, evento e outbox confirmam/revertem juntos. Reserva específica de organização
reconhece somente pedido ativo de hortifruti. O ADR-0038 admite reserva conversacional neste setor
somente para dúvida informativa explícita; espera e agradecimento permanecem locais. Perfil público
da loja entra na assinatura da referência e da saída, com revalidação até a barreira de envio.

Tabelas aditivas `pausas_humanas_atendimento` e `mensagens_humanas_atendimento` guardam loja/contato,
correlação, instante, término e geração, sem texto próprio. Mesma retenção de auditoria existente.
Deduplicação e renovação da pausa, geração e invalidação da outbox compartilham transação; preservar
escolha de retomada pendente. Não regravar pedidos antigos ou remover pausa no reinício.

TTL bloqueia ferramentas e publicação; marco local bloqueia entradas da janela processadas tarde.
Geração mínima impede saídas antigas, inclusive preferências reservadas antes da intervenção.
Saídas novas recebem geração atual para não bloquear confirmações de preferência após expirar.
Barreira de publicação humana antecede SDK e reconfere intervenções ocorridas durante o gate final;
preparo/fallback de mídia também reconferem. Efeito já iniciado não é revogável.
Complemento [ADR-0033](../decisions/0033-quentinha-delivery-e-troco.md): política opcional de
quentinhas, pagamento maquininha, etapa troco e declaração de troco usam JSON existente validado,
com mesma transação/revisão e retenção do pedido. Não regravar histórico. Novos pedidos capturam
política da publicação; valores de troco não entram em IA, contadores ou auditoria. Apenas a expressão
afirmativa SEM TROCO sem números é permitida no contexto mínimo pelo ADR-0038. Downgrade para versão
sem esses campos exige ensaio de compatibilidade antes de abrir a base.

Encerramento normal mantém observador humano até fila/barreira estáveis. Não promete recuperação
de intervenção ainda não persistida em encerramento abrupto do processo ou falha do dispositivo.
