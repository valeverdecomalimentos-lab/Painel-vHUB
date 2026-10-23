# ADR-0020 — Identificação legível e gestão humana dos pedidos

- **Status:** Aceito
- **Data:** 2026-10-11
- **Decisor:** proprietário, que pediu nome/telefone, aba de concluídos, linha do tempo e edição humana
- **Códice:** §18, §30, §40, §43, §57–§59, §65–§73, §98

## Decisão e alternativas

| Critério     | Ocultar só na interface                   | Gestão persistida e revisão explícita        | Reescrever Consumer e automatizar finalização |
| ------------ | ----------------------------------------- | -------------------------------------------- | --------------------------------------------- |
| Custo        | baixo                                     | local, sem API de IA                         | alto, nova integração                         |
| Risco        | histórico incompleto após reinício        | revisão concorrente e histórico transacional | perda e efeitos comerciais                    |
| Complexidade | baixa                                     | moderada, reusa SQLite/IPC                   | alta                                          |
| Performance  | simples, filtro após limite perde abertos | filtro antes do limite e páginas limitadas   | depende de PDV/rede                           |
| Segurança    | LID pode parecer telefone                 | telefone verificado e vínculo único por loja | autoridade não autorizada                     |
| Manutenção   | regra somente visual                      | contratos e dono de pedidos                  | acoplamento externo                           |
| Migração     | nenhuma                                   | tabelas e campos opcionais aditivos          | destrutiva                                    |
| Evolução     | fraca                                     | identidade separada da chave interna         | exige decisão futura                          |

Nome administrativo vem da projeção Consumer por vínculo único do telefone; excluídos e vínculo
ambíguo não identificam a pessoa. Sem nome, mostrar telefone exato verificado, sem inferir telefone
dos dígitos de um LID. Sem verificação, mostrar indisponibilidade honesta. Manter contatoId como
chave interna. Guardar somente associação observada loja/contato/telefone; nunca autoriza financeiro
por cache. Firebase não está conectado: não criar fonte remota, credencial ou sincronização implícita.

Pedido aprovado fica aberto até ação humana de concluir. Conclusão é metadado aditivo persistido,
não altera o enum existente nem significa pagamento/entrega comprovados. Cancelados ficam na aba
de encerrados com rótulo próprio. Nada é apagado ao concluir ou trocar aba. Filtro é aplicado antes
do limite, com paginação por chave. Pedidos encerrados são somente leitura.

Edição humana de itens, quantidades, formatos, escolhas, observações, modalidade e endereço exige
confirmação e motivo. Não aceita preço, saldo, cliente ou identidade alterada. Validar prato/opções
no catálogo permitido; devolver à revisão, invalidando aprovação anterior. Suspender automação da
conversa sem apagar preferências. Revisão stale, impressão em andamento e conflito de pedido ativo
recusam alteração, sem sobrescrever outro pedido. Não envia correção ou imprime automaticamente.
Envio em andamento recusa edição; respostas reativas pendentes anteriores são substituídas na
mesma transação do takeover, sem suprimir confirmação de preferência. Seleção distingue versões
do mesmo prato, e confirmação de conclusão fica vinculada à revisão exibida.

Cada revisão nova salva snapshot e ação na mesma transação do pedido. Registro antigo conserva
somente snapshot disponível, marcado como anterior; não inventar eventos passados. Linha do tempo
permite conferir conteúdo antes/depois. Snapshots/endereço/motivo seguem retenção do pedido, não
prazo ampliado de auditoria. Auditoria operacional mantém apenas metadados, sem conteúdo em logs.

Rejeitados excluir pedidos concluídos, transformar LID em telefone, associar clientes por nome,
editar financeiro, reaproveitar aprovação após alteração e afirmar identidade sem evidência.
Donos: [Pedidos assistidos](../domains/pedidos-assistidos.md) e
[Persistência do atendimento](../domains/persistencia-atendimento.md). Não reabrir versão anterior
para operar a nova gestão; não se migra ou altera a base Consumer.

## Complemento — encerramento e retomada individual, 2026-10-12

Após diagnosticar uma conversa que continuava suspensa depois de cancelar o pedido, o proprietário
autorizou a opção conjunta **Encerrar atendimento e retomar o bot deste cliente** ao concluir ou
cancelar. A opção é desmarcada inicialmente e exige confirmação da revisão/pausa exibidas.
As ações anteriores sem opção permanecem compatíveis e não liberam a conversa implicitamente.

| Alternativa                       | Avaliação                                                           | Decisão   |
| --------------------------------- | ------------------------------------------------------------------- | --------- |
| Retomar todos ou por timeout      | interrompe outros atendimentos e não possui autorização             | rejeitada |
| Duas chamadas consecutivas        | pode concluir o pedido e falhar ao retomar, sem atomicidade         | rejeitada |
| Comando opcional na revisão local | reusa retomada auditada e transação SQLite, sem novo efeito externo | aceita    |

Pedido, histórico, conclusão/cancelamento, auditoria, substituição de pendentes reativas e retomada
confirmam juntos ou revertem juntos. Loja/contato derivam do pedido, com reconferência da revisão e
do marco humano; outro pedido aberto, inclusive aprovado não concluído, ou envio/impressão em
andamento impede a ação conjunta. Supressão, preferências e confirmação de descadastro permanecem.
O comando é recusado na aprovação e na impressão. Não cria saída: somente nova entrada posterior
ao marco pode receber menu, mantendo o descarte conservador do ADR-0017.

Campos opcionais de comando/metadado são aditivos, sem nova tabela, enum ou reescrita de registros.
Não retomar retroativamente pedidos já encerrados nem modificar perfis reais pela atualização.
Reavaliar se houver vários atendentes ou aprovação de retomada sem confirmação individual.
