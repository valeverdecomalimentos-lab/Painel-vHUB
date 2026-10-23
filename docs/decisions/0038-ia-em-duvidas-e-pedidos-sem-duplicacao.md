# ADR-0038 — IA em dúvidas e pedidos sem duplicação

- **Status:** aceito pelo proprietário nesta sessão
- **Data:** 2026-10-22
- **Dono:** Pedidos assistidos
- **Complementa:** ADRs 0019, 0023, 0027, 0032 e 0033

## Contexto e decisão

O proprietário pediu ampliar a interpretação de mensagens difíceis, responder dúvidas usando
informações existentes e imprimir uma única versão da lista de hortifruti. Sem IA disponível,
o atendimento deve continuar com o roteiro local e o texto original preservado.

| Critério          | Texto livre irrestrito do modelo | Escolhas e fatos públicos validados  | Somente roteiro rígido |
| ----------------- | -------------------------------- | ------------------------------------ | ---------------------- |
| Dúvidas           | pode inventar fatos comerciais   | escolhe dados publicados existentes  | pouca ajuda contextual |
| Pedido complexo   | altera campos sem evidência      | catálogo, trecho original e domínio  | exige repetir escolhas |
| Privacidade       | expõe contexto excessivo         | dados mínimos, sem perfil do cliente | processamento local    |
| Falha do provedor | atendimento dependente           | pergunta local e original            | disponível             |

Foi escolhida a interpretação estruturada com validação local. IA continua opcional, com chave,
modelo e habilitação já configurados, cotas compartilhadas e chamadas fora da transação. Não se
habilita provedor automaticamente nem se muda armazenamento de credenciais ou política financeira.

## Pedidos difíceis

Escolhas locais simples continuam sem chamada. Encontrar só pagamento/modalidade em uma mensagem
longa não significa compreender os demais campos; o restante passa a ser avaliado pela IA quando
o contexto mínimo for permitido. Erro próximo de uma única opção publicada pode comprovar guarnição
ou salada; empate e produto inexistente não são aceitos. Restrições alimentares pedem atendente.

No exemplo “Nhoque...sem farofa....substitui bata fruta..salada mista...pagamento em dinheiro...
sem troco....OBDA.”, a IA pode propor Nhoque, Batata frita e Mista com evidência literal. A mensagem
original permanece nas observações para conferir a substituição, sem duplicar trechos. Quantidade
e modalidade ausentes são perguntadas. Não inferir uma unidade ou entrega. Endereço vem do vínculo
verificado do programa, com as mesmas verificações de origem/sessão; nunca vem do modelo.

SEM TROCO afirmativo pode ser aplicado localmente após dinheiro explícito. Mensagem com troco e
qualquer número, condição, dúvida ou negação não usa essa extração nem vai para a IA. O roteiro
local pergunta a declaração necessária; não calcular total, diferença ou recebimento.

## Dúvidas durante o atendimento

Uma pergunta informativa não cria pedido nem avança campos do rascunho. Recebe uma única resposta
e retoma a pergunta da etapa atual. Consulta determinística de produto, financeiro, comandos,
retomada pendente, restrições e intervenção humana mantêm prioridade.

O contexto usa nome, horário, endereço e contato públicos da loja, cardápio vigente, continuação
publicada e orientações do roteiro correspondente ao setor. O modelo seleciona IDs existentes;
o aplicativo monta a resposta com o texto cadastrado. Não aceitar prosa factual arbitrária, IDs
desconhecidos, estoque, preço ou prazos inventados. Falta de informação pede conferência da equipe.
Perguntas reconhecidas sobre fatos públicos também funcionam sem IA. Perfil e publicação fazem
parte da assinatura reconferida até o envio; alterações invalidam respostas antigas.

## Hortifruti e limites

A lista sai uma vez na resposta e na comanda: versão organizada validada, ou original em falha,
ausência de IA, limite ou resultado inválido. A solicitação inicial não é reimpressa como outra
lista. Original continua persistido e disponível para conferência humana. Não normalizar automaticamente
uma lista que já foi aceita localmente sem interpretação nem separar produtos por suposição.

Dúvidas informativas explícitas podem usar o mesmo seletor de fatos no hortifruti; espera e
agradecimento conservam orientação local. Não sugerir refeições nem prometer maquininha nesse setor.

Rejeitados agente irrestrito com acesso ao banco, envio de perfil/endereço do cliente ao provedor,
inferência de quantidade, normalização sem evidência, impressão duplicada e dependência obrigatória
de IA. Tentativas reservadas não comprovam sucesso ou consumo da conta externa. Validação local
com provedores simulados não substitui ensaio do provedor e WhatsApp reais.
