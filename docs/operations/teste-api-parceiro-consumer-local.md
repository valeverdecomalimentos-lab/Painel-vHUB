# Teste local da API do Parceiro Consumer

Este roteiro verifica conexão e autenticação no mesmo computador. A fila começa vazia; ele não
publica um pedido do WhatsApp nem confirma abertura ou impressão de comanda no Consumer.
Em 12/12/2026, dois pedidos preparados no vHUB não apareceram na fila do Consumer. Esse resultado
é esperado neste modo: a comanda foi destinada à impressora local e o atendimento não publica
eventos na API do parceiro.

## Preparar

1. Abra uma compilação atual do Painel vHUB e o Consumer no mesmo Windows.
2. No vHUB, abra **Configurações → Consumer e backup → API do Parceiro Consumer**.
3. Gere o token da loja ativa e copie-o na hora. O painel guarda apenas o verificador e não mostra
   o segredo novamente.
4. Clique em **Iniciar API local**. O painel deve mostrar quatro URLs que começam com
   `http://127.0.0.1:18167/`. Se falhar, confira token ativo e porta local ocupada.

## Configurar no Consumer

1. Abra **Apps → Pedidos Online → API do parceiro**.
2. Use `vHUB` como nome do parceiro. Preencha CNPJ, razão social e URL da logo com dados
   verdadeiros do responsável legal e um ativo acessível; não copie o CNPJ da loja por suposição.
3. Cole o token e as quatro URLs nos campos GET/POST correspondentes. A URL base de detalhes é
   `/api/Order`; o exemplo do fornecedor atende `GET /api/Order/{orderId}`. Confirme no teste como
   a versão instalada acrescenta o ID.
4. Clique em **Validar e Salvar**. Depois, no vHUB, clique em **Atualizar diagnóstico**. Um horário
   de chamada autenticada prova que alguma requisição com token válido chegou à API local. Ele
   ainda não prova que todos os quatro endpoints foram aceitos pelo PDV.

Se a validação falhar, preserve a mensagem exata do Consumer e confira token, URLs, licença e
porta. Se os aplicativos estiverem em computadores diferentes, `127.0.0.1` aponta para máquinas
diferentes: não use essas URLs como configuração de rede.

## Limite do ensaio

Mesmo após **Validar e Salvar**, nenhum pedido do atendimento será enviado. O aceite completo exige
códigos de produtos, valores, pagamento e identidade do cliente conferidos; depois, um pedido de
teste autorizado deve ser comparado linha a linha no Consumer antes de ativar impressão automática.

Referência: [manual oficial da API do Parceiro](https://ajuda.programaconsumer.com.br/integracao-api-do-parceiro/).
