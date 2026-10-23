# ADR-0028 — Pausa por mensagem do atendente

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-13
- **Decisor:** proprietário; ao responder no WhatsApp, pausar aquela conversa por dez minutos
- **Códice:** §18, §30, §38–§43, §57–§59, §65–§73, §98

## Decisão

Mensagem própria enviada por uma pessoa pausa respostas automáticas daquele contato/loja por
dez minutos desde a observação local; outra mensagem humana renova a janela. Manter metadados
duráveis das entradas, pedido, histórico e preferências, sem preencher etapas ou responder durante
a pausa, inclusive MENU. Opt-out permanece registrado. Não descartar o rascunho ou copiar a
mensagem humana para IA; registrar somente identidade de evento/contato e marcos da pausa.

Após expirar, responder somente a uma nova entrada. Não enviar mensagem pelo relógio nem executar
entradas/respostas antigas da janela. Assumir/edição/aprovação explícitos conservam sua pausa humana
existente: a janela automática não libera essas operações. Reconexão não apaga a janela persistida.

`message_create` inclui mensagens próprias; não comprova sozinho que são humanas. Bufferizar eventos
enquanto um envio programático aguarda seu identificador, excluir por ID exato e publicar os demais
como intervenção humana. Não comparar só texto nem silenciar outras conversas. Identidade ambígua
ou falha de registro exige bloqueio conservador e diagnóstico sanitizado. Envio físico já iniciado
não pode ser revogado; reconferir pausa/geração antes dos próximos efeitos.

`fromMe` identifica a conta própria, não prova pessoa física: outras ferramentas externas à aplicação
também causam pausa conservadora. Conferir par PN/LID atual e registrar ambos; falha de identidade
ou persistência pode bloquear a sessão até reconectar, não somente aquela conversa. Intervenções
observadas em preparação/compatibilidade de mídia ou no gate final precedem o SDK; fallback reconfere.
Encerramento normal drena publicações já observadas antes de remover o observador. Interrupção abrupta
antes do commit não oferece essa garantia; exige ensaio no aparelho.

Metadados aditivos usam retenção operacional existente. Pausa/geração e invalidação da outbox
confirmam/revertem juntos. ID repetido não renova a janela; mensagens sem destino individual ou
chave verificável não alteram cliente. Proatividade/campanhas continuam fora deste incremento.

## Alternativas

| Critério     | Assumir só no painel   | Pausa por qualquer fromMe | Pausa por origem verificada             |
| ------------ | ---------------------- | ------------------------- | --------------------------------------- |
| Custo        | local                  | local                     | local                                   |
| Risco        | bot junto do operador  | bot pausa a si mesmo      | ID de envio, marcos e geração           |
| Complexidade | existente              | simples incorreto         | tracker e metadado por contato          |
| Performance  | depende de ação manual | bloqueia todo retorno     | resolução após envio em andamento       |
| Segurança    | gates existentes       | confunde autoridade       | falha conservadora                      |
| Manutenção   | operação duplicada     | loops de silêncio         | dono de origem/pausa separado           |
| Migração     | nenhuma                | estado volátil            | tabelas aditivas                        |
| Evolução     | limitada ao painel     | sem evidência             | piloto verifica comportamento da sessão |

Fonte primária: [evento message_create](https://docs.wwebjs.dev/Client.html#event:message_create).
Substitui o limite de não detectar resposta no celular do ADR-0023, sem remover Assumir permanente.
Donos: [Atendimento personalizado](../domains/atendimento-personalizado.md) e
[Persistência](../domains/persistencia-atendimento.md).
