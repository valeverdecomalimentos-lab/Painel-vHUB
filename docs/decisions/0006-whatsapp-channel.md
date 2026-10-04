# ADR-0006 — Canal de WhatsApp e Adapter de Mensageria

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28
- **Decisor:** proprietário do projeto
- **Códice:** §30, §39, §73, §98 e §103

## Contexto

O legado usa automação web com `whatsapp-web.js` e Puppeteer e funciona na operação real. O
proprietário determinou que esse fluxo continue como canal ativo do primeiro produto comercial,
mantendo espaço arquitetural para outros adapters no futuro.

O domínio não conhece biblioteca, navegador ou provedor. O adapter expõe capacidades normalizadas
para conectar, receber mensagem, enviar conteúdo autorizado, consultar estado, correlacionar recibo
e encerrar sessão.

## Problema

Como preservar o canal comprovado no legado, melhorar estabilidade e desempenho e ainda permitir
troca futura de tecnologia sem reescrever campanhas, consentimento, cobrança ou atendimento?

## Opções avaliadas

- **A — Canal oficial:** integração por API, webhooks e recursos do provedor.
- **B — Automação web:** sessão local baseada em navegador, compatível com o legado.
- **C — Adapter substituível:** porta comum, capacidades declaradas e um único canal ativo por
  instalação.

## Decisão

Adotar **C + B no MVP**: `CanalMensageria` como porta comum e automação web como adapter ativo. O
adapter oficial não é requisito do primeiro produto, mas poderá ser adicionado sem alterar o domínio.

O proprietário assume as decisões legais e comerciais relacionadas ao uso do canal. A engenharia é
responsável pela estabilidade, observabilidade, recuperação, limites de recursos e prevenção de
envio duplicado.

Somente um adapter e uma sessão podem estar ativos para a loja operacional. A troca de loja encerra
ou pausa com segurança o contexto anterior antes de iniciar o próximo.

## Controles operacionais obrigatórios

1. A fila de saída é durável e cada intenção possui chave idempotente estável.
2. Timeout após entrega ao navegador resulta em estado `indeterminado`, nunca em reenvio automático.
3. Perda de sessão, navegador inconsistente ou falha de autenticação pausa novos envios.
4. Reconexão exige QR ou ação explícita do operador e reconciliação antes de liberar a fila.
5. Reinício não retoma mensagens que aguardavam confirmação humana e não converte rascunho em envio.
6. Consentimento, supressão, finalidade, frequência e janela são revalidados imediatamente antes de
   cada mensagem.
7. O adapter não segmenta clientes, não calcula cobrança e não decide conteúdo ou destinatário.
8. Logs e diagnósticos não incluem cookies, tokens, QR, conteúdo integral ou PII desnecessária.
9. Sessão e cache do navegador são isolados por loja e nunca entram em backup portátil comum.
10. Concorrência, memória, tempo de inicialização e saúde do navegador são limitados e medidos.
11. Não existe failover silencioso entre adapters nem retry automático de operação indeterminada.
12. Encerramento aguarda a operação corrente até o limite configurado e persiste o estado restante.

## Estados mínimos da sessão

```text
desconectada -> iniciando -> aguardando_qr -> pronta
pronta -> degradada -> pausada -> requer_reconexao
qualquer estado -> encerrando -> desconectada
```

Somente `pronta` aceita uma nova operação. `degradada`, `pausada` e `requer_reconexao` preservam a
fila sem dispará-la.

## Consequências

- `whatsapp-web.js`, Puppeteer e detalhes do navegador ficam confinados ao adapter.
- Compatibilidade de versões e comportamento do legado exigem testes de caracterização.
- Saúde da sessão pode ser consultada sem executar envio.
- A interface mostra estado, fila pendente, última atividade e orientação de recuperação.
- Atendimento, campanha e cobrança usam a mesma infraestrutura, mas conservam políticas e filas
  lógicas separadas.
- Cobrança cordial só pode produzir uma operação unitária após confirmação humana individual,
  conforme ADR-0014.

### Compatibilidade e cadeia de dependências

O adapter mantém `whatsapp-web.js` 1.34.7, compatível com o legado. O Puppeteer 24.38.0 observado no
legado foi substituído por 25.12.0 mediante override explícito porque sua cadeia continha alertas
altos de escrita arbitrária via `extract-zip`. A combinação fora da faixa declarada pelo adapter só
pode ser promovida após smoke real de inicialização, QR, sessão persistida, envio, recebimento e
encerramento. Falha nesse smoke bloqueia a release; não autoriza retorno silencioso à versão
vulnerável.

## Alternativas rejeitadas no MVP

**A como requisito inicial** foi rejeitada pelo proprietário por não reproduzir tão bem a operação
já comprovada. **B acoplada diretamente ao domínio** foi rejeitada porque impediria evolução,
isolamento e testes determinísticos.

## Impacto na migração

O legado permanece somente leitura. A migração caracteriza conexão, QR, recebimento, envio, mídia,
recibo, timeout, perda de sessão e encerramento. Deve existir uma única autoridade de envio por
finalidade durante o corte.

Nenhuma sessão é copiada automaticamente. O novo produto inicia sua própria sessão e só assume a
fila depois de pausa, reconciliação e confirmação do operador.

## Condições para reabrir

1. regressão operacional relevante ou incompatibilidade persistente do adapter web;
2. necessidade comprovada de capacidade exclusiva de outro canal;
3. mudança de volume que exija outra arquitetura de execução;
4. decisão do proprietário de habilitar um segundo adapter.
