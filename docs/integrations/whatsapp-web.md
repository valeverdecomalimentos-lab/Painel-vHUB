# Automação web do WhatsApp

- **Status:** QR e envio manual validados; entrada e menu automático implementados, aguardando piloto
- **Decisão:** [ADR-0006](../decisions/0006-whatsapp-channel.md)
- **Referência somente leitura:** `C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas`
- **Versões observadas no legado:** `whatsapp-web.js` 1.34.7 e Puppeteer 24.38.0
- **Versões ativas:** `whatsapp-web.js` 1.34.7 e Puppeteer 25.12.0 com override auditado

## Objetivo

Substituir a automação comprovada do legado por um adapter isolado, testável e recuperável, mantendo
conexão por QR, atendimento, texto e mídia sem acoplar o domínio ao navegador.

## Base observada e melhorias do alvo

O legado comprova QR em memória, conexão, envio de texto e mídia, estado pronto, falha de autenticação,
desconexão, consulta de saúde e encerramento do cliente. Ele usa uma identidade fixa de sessão e não
comprova atendimento de entrada.

O alvo acrescenta isolamento por sessão operacional, geração de instância, outbox durável, QR
validado na interface e recebimento normalizado de mensagens individuais. Estado global e fila em
memória do legado não são copiados.

## Primeiro incremento executável

A primeira conexão real é deliberadamente assistida e serve para validar a instalação antes de
ligar campanhas, retenção, cobrança ou atendimento automático:

1. o operador inicia a sessão operacional da instalação e acompanha o estado sanitizado;
2. o QR existe somente em memória e é exibido enquanto aguarda pareamento;
3. após o estado pronto, o operador informa um contato de teste autorizado e o texto;
4. cada envio de teste exige ação manual explícita na interface;
5. desconexão, falha de autenticação ou resultado incerto encerram a tentativa sem retry automático.

Esse caminho não lê uma lista de clientes, não agenda mensagens, não inicia conversa sozinho e não
autoriza envio em lote. O menu automático responde somente a uma conversa iniciada por contato
individual, depois de persistir evento e saída idempotente. Campanhas, retenção e cobrança cordial
continuam desabilitadas até passarem pelos casos de uso e gates próprios de D-04.

## Entrada e resposta automática

O evento `message` do cliente web é reduzido a correlação, remetente, horário, tipo e indicador de
mídia. Apenas contatos individuais no formato de telefone `@c.us` entram no atendimento; grupos,
status, mensagens próprias, remetentes sem telefone verificável e textos acima do limite são
ignorados. Identificadores `@lid` ainda não são convertidos em telefone e, por segurança, não podem
acessar o fluxo financeiro.

Cada evento elegível segue para a transação SQLite. A resposta textual é reservada uma vez,
enviada pela sessão da loja ativa e marcada como `enviada` somente depois do retorno do adapter.
Falha comprovadamente anterior ao envio vira `falha_confirmada`; falha depois da chamada externa vira
`indeterminada`. Nenhuma delas é reenviada automaticamente. O reinício também converte saídas
`pendente` ou `enviando` em `indeterminada`. Resposta automática com imagem permanece desabilitada até
o contrato de mídia e a publicação do cardápio serem concluídos.

O piloto está descrito em [dois celulares próprios](../operations/piloto-whatsapp-dois-celulares.md).
O aplicativo permite uma instância por perfil e aguarda encerrar o navegador ao sair. Eventos de
entrada já aceitos são drenados antes do adapter e do SQLite serem fechados. Se a drenagem ultrapassa
30 segundos, o canal é encerrado para abortar a chamada externa limitada por timeout, sem apagar a
sessão. Troca de sessão durante a validação do destinatário cancela o envio antes da chamada externa.

Comandos de conexão concorrentes são recusados até a operação atual terminar; o fechamento espera
essa operação e impede novas conexões. O renderer não fornece identificador de loja para criar caminho
ou sessão. Eventos de uma sessão em falha e conversões de QR substituídas ou concluídas após o
pareamento são ignorados.

Em 2026-09-29, o smoke local abriu o navegador pelo Electron e gerou QR real em perfil temporário.
O perfil foi removido ao final. A validação de pareamento, persistência da sessão e envio/recebimento
com contato autorizado depende da ação do operador na interface.

## Fronteira do adapter

```text
caso de uso autorizado
  -> outbox durável
  -> executor unitário da loja ativa
  -> CanalMensageria
  -> adapter web
  -> navegador isolado
```

Entrada mínima: instalação, loja, correlação, chave idempotente, destinatário normalizado, conteúdo
validado, finalidade, autorização, validade e política de entrega. Saída: identificador externo
quando conhecido, horário e resultado `aceito_pelo_adapter`, `falha_transitoria`,
`falha_permanente`, `indeterminado` ou `reautenticacao_requerida`. “Entregue” exige recibo externo
caracterizado; retorno de `sendMessage` não comprova entrega ao cliente.

## Máquina de estados

```text
desconectada -> iniciando -> aguardando_qr -> pronta
pronta -> degradada -> pausada -> requer_reconexao
requer_reconexao -- ação explícita do operador --> iniciando
qualquer estado -> encerrando -> desconectada
```

- Só `pronta` aceita nova operação.
- `degradada` termina a operação corrente quando seguro e bloqueia a próxima.
- `pausada` preserva a outbox e requer diagnóstico ou ação humana.
- `requer_reconexao` descarta QR expirado da memória e solicita novo pareamento. Timer, backoff e
  reinício não executam essa transição.
- Eventos atrasados de instância anterior são ignorados por identificador de geração.

## Concorrência e desempenho

1. Um único processo de navegador e cliente por loja ativa.
2. Inicialização, reinício e encerramento usam exclusão mútua e são canceláveis por geração.
3. O executor lê a outbox sob demanda; não carrega toda a base ou mídia na memória.
4. Mídia é transmitida com limite de tamanho e liberada após o envio, sem cache duplicado.
5. Backpressure limita a 100 eventos em memória; excesso gera falha estruturada e não cresce a fila.
6. Health checks são baratos, não abrem nova página e não executam envio.
7. Métricas cobrem tempo de inicialização, memória do navegador, latência, tamanho da fila, falhas,
   desconexões e resultados indeterminados.
8. Validação do destinatário e envio têm limite de 30 segundos; timeout após a chamada degrada a
   sessão e exige reconexão.
9. Os limites serão confirmados por benchmark no hardware mínimo suportado antes do cutover.

## Idempotência e recuperação

- A intenção é gravada antes de chamar o adapter.
- Uma chave idempotente representa uma única mensagem lógica e nunca é reciclada.
- Timeout depois da chamada resulta em `indeterminado`; não há retry automático.
- Sucesso conhecido encerra a intenção; falha permanente exige nova decisão do caso de uso.
- Falha transitória antes de qualquer efeito só pode voltar à fila se a política da intenção autorizar.
- `cobranca_assistida` sempre usa `retryAutomatico: false`; executor e adapter não sobrescrevem.
- Reconexão não libera a fila até reconciliar operações em andamento ou indeterminadas.
- Reinício nunca converte rascunho ou confirmação vencida em mensagem.
- Toda `tentativa_iniciada` sem resultado persistido vira `indeterminado` durante a recuperação.

## Sessão e diagnóstico

- `LocalAuth`, cache e perfil do navegador ficam no diretório do perfil local da instalação, com
  identificador opaco da loja ativa resolvido exclusivamente no processo principal.
- Fechar ou desconectar encerra o navegador sem executar logout, preservando a sessão enquanto o
  WhatsApp a reconhecer. Revogação no celular exige novo QR.
- A tela não aceita nome ou identificador como requisito de conexão. A fonte de contexto já encerra a
  sessão anterior e deriva outra identidade quando a loja ativa muda; a configuração visual para
  cadastrar e trocar várias lojas permanece um incremento separado.
- Cookies, tokens, QR e conteúdo integral não entram em log, grafo, diagnóstico ou backup portátil.
- A tela expõe estado sanitizado, última mudança, erro classificado e ação de recuperação.
- Uma rejeição interna conhecida do `whatsapp-web.js` durante a reinjeção é capturada, degrada a
  sessão e exige reconexão; nenhum detalhe da exceção ou conteúdo de conversa é exposto.
- Arquivo de diagnóstico contém versões, capacidades, métricas e correlações, sem material de sessão.
- Outbox contém destinatário e conteúdo e segue retenção, criptografia e exclusão do ADR-0011.

## Testes obrigatórios

- contrato do port sem carregar Electron ou navegador;
- duas inicializações concorrentes produzem uma única instância;
- evento atrasado não altera a geração atual;
- QR válido, expirado, inválido e falha de conversão;
- `ready`, `auth_failure`, `disconnected`, timeout e encerramento interrompido;
- queda entre chamada e recibo produz `indeterminado` sem retry;
- restart preserva outbox e não envia item sem autorização válida;
- isolamento de sessão, fila e métricas entre lojas;
- texto, mídia, tamanho excedido e destinatário inválido;
- logs e diagnóstico sem cookies, tokens, QR ou PII desnecessária;
- benchmark de inicialização, memória estável e processamento prolongado.

## Critério para implementar o adapter

D-04 e D-10 estão aceitas. `CanalMensageria`, entrada normalizada, caso de uso, SQLite versionado,
outbox unitária e recuperação conservadora estão implementados e testados. O próximo gate é o piloto
assistido de entrada e menu com as duas contas próprias, incluindo restauração da sessão. Campanhas,
retenção e consultas Consumer continuam fora deste executor. A mídia do cardápio já usa repositório
local controlado, PNG/JPEG/WEBP com assinatura validada e limite de 16 MB; o texto segue como legenda.
Na incompatibilidade conhecida da biblioteca, a mesma mídia é repetida uma vez como documento.
