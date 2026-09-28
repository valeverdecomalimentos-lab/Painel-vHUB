# Automação web do WhatsApp

- **Status:** baseline e contratos v1 implementados; adapter real é o próximo incremento
- **Decisão:** [ADR-0006](../decisions/0006-whatsapp-channel.md)
- **Referência somente leitura:** `C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas`
- **Versões observadas no legado:** `whatsapp-web.js` 1.34.7 e Puppeteer 24.38.0

## Objetivo

Substituir a automação comprovada do legado por um adapter isolado, testável e recuperável, mantendo
conexão por QR, atendimento, texto e mídia sem acoplar o domínio ao navegador.

## Base observada e melhorias do alvo

O legado comprova QR em memória, conexão, envio de texto e mídia, estado pronto, falha de autenticação,
desconexão, consulta de saúde e encerramento do cliente. Ele usa uma identidade fixa de sessão e não
comprova atendimento de entrada.

O alvo acrescenta isolamento por loja, geração de instância, outbox durável, QR validado na
interface, backpressure e recebimento de mensagens como capacidade futura do adapter. Estado global
e fila em memória do legado não são copiados.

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
5. Backpressure limita itens em preparação e impede crescimento ilimitado de promises.
6. Health checks são baratos, não abrem nova página e não executam envio.
7. Métricas cobrem tempo de inicialização, memória do navegador, latência, tamanho da fila, falhas,
   desconexões e resultados indeterminados.
8. Limites absolutos serão definidos por benchmark no hardware mínimo suportado antes do cutover.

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

- `LocalAuth`, cache e perfil do navegador ficam em diretório exclusivo da loja ativa.
- Troca de loja encerra o cliente anterior antes de resolver o novo diretório.
- Cookies, tokens, QR e conteúdo integral não entram em log, grafo, diagnóstico ou backup portátil.
- A tela expõe estado sanitizado, última mudança, erro classificado e ação de recuperação.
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

D-04 e D-10 estão aceitas. `CanalMensageria`, schema de entrada, persistência transacional e caso de
uso inicial estão implementados e testados. Antes de conectar `whatsapp-web.js`, ainda faltam o
adapter SQLite com migrations/recuperação e a caracterização de eventos recebidos no legado.
