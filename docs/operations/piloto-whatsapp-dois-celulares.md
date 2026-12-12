# Piloto real com dois celulares

## Ensaio em desenvolvimento — 12/12/2026

Execute `npm run dev` e abra **Atendimento → Gerar QR Code e conectar**. O QR foi gerado em
perfil temporário isolado nesta data, sem pareamento. Para validar a sessão real, leia o QR com
uma conta de teste própria e confira **Estado: conectado** e o número exibido. Não registre o QR,
arquivos da sessão ou conversas no repositório.

Feche o painel, encerre o comando dev e inicie `npm run dev` novamente no mesmo perfil do Windows.
Clique em **Gerar QR Code e conectar**: a sessão válida deve voltar a **conectado** sem novo QR.
Se aparecer QR ou falha, anote apenas o estado e a mensagem sanitizada da tela. Não apague a pasta
da sessão para tentar corrigir. Confirme no celular em **Aparelhos conectados** se o vínculo persiste.

Somente depois da conexão estável, use as contas próprias A e B dos casos abaixo. O envio de teste
é manual e unitário; confira no B antes de repetir qualquer operação de resultado incerto.

Data: 2026-09-30. Escopo autorizado: duas contas próprias do proprietário, uma operando como loja
e outra como destinatário. Este ensaio valida o canal real e a recuperação de sessão. Não substitui
o programa anterior nem comprova prontidão de todas as funcionalidades da loja.

## Preparar e abrir

1. Use Windows com Chrome ou Edge instalado e conexão à internet nos dois celulares e no computador.
2. Abra `release/win-unpacked/Painel vHUB.exe`. Mantenha o restante da pasta junto ao executável.
   Esse é o aplicativo empacotado; não depende do servidor de desenvolvimento.
3. Acesse **Atendimento**. Não informe nome, identificador ou código de loja; o aplicativo resolve a
   loja ativa localmente.
4. Clique **Gerar QR Code e conectar**. No celular A, abra **Aparelhos conectados → Conectar
   aparelho** e leia o QR exibido na área reservada da tela.
5. Aguarde **Estado: conectado** e confira o número do celular A na tela.

Somente o operador faz o pareamento. Não fotografe nem compartilhe QR ou arquivos da sessão.
Os envios desta tela são unitários e manuais; não há lista de clientes nem execução automática.

## Execução e registro

Preencha a coluna Resultado somente após observar o comportamento real. Não registre telefones,
QR, conversa privada ou credenciais no Git. O número de casos aprovados mede apenas a execução
deste roteiro; não é uma porcentagem de segurança ou de completude do produto.

| Caso | Ação                                                                              | Resultado esperado                                                     | Resultado                            |
| ---- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| P-01 | Parear o celular A                                                                | Estado conectado e número correto                                      | Aprovado pelo operador em 2026-10-01 |
| P-02 | Informar número B com país/DDD, texto `Teste vHUB 01`, confirmar e enviar uma vez | Texto aparece uma única vez no B; tela informa aceite                  | Aprovado pelo operador em 2026-10-01 |
| P-03 | Responder pelo celular B com `Recebido 01`                                        | Contador de entradas aumenta; não há resposta automática               | Pendente                             |
| P-04 | Tentar novo envio sem marcar novamente a confirmação                              | Botão de envio bloqueado                                               | Pendente                             |
| P-05 | Clicar Desconectar                                                                | Estado desconectado e envio bloqueado                                  | Pendente                             |
| P-06 | Fechar, reabrir e clicar em gerar QR/conectar                                     | Sessão válida restaurada; QR somente se WhatsApp exigir reautenticação | Pendente                             |
| P-07 | Observar B após reconectar; enviar manualmente `Teste vHUB 02`                    | Nenhum reenvio de `01`; `02` recebido uma única vez                    | Pendente                             |
| P-08 | Abrir novamente o mesmo executável com o painel aberto                            | Janela existente recebe foco; não abre uma segunda operação            | Pendente                             |

O contador observa eventos de entrada da conta, incluindo outras conversas; ele não identifica o
remetente nem persiste o histórico. Faça o ensaio em um intervalo sem outras mensagens ou registre
essa interferência. O conteúdo das respostas ainda não aparece no painel.

Para inverter os papéis dos celulares, remova o aparelho pelo WhatsApp de A e então gere um novo QR
para parear B. A instalação opera uma conta por vez. Não reutilize o mesmo perfil de navegador do
legado.

## Recuperação

- QR ausente ou falha de conexão: confira a internet e Chrome/Edge. Desconecte e inicie novamente
  por ação manual. A inicialização tem limite de tempo; um QR antigo não deve ser reaproveitado.
- Resultado de envio indeterminado: confira primeiro a conversa no celular B. Não repita o clique
  presumindo que a mensagem não foi enviada.
- Sessão restaurada com outro número: remova o aparelho em **Aparelhos conectados** no celular e
  gere novo QR; não há identificador de loja para editar na tela.
- Fechamento com erro: confira os aparelhos conectados no celular antes de reconectar.
- Encerrar o piloto: clique Desconectar e feche o painel. Isso preserva a sessão local. Para revogar
  o vínculo, remova este aparelho em **Aparelhos conectados** no celular A.

Nenhum passo exige apagar dados do Consumer, reinstalar o legado ou importar sua sessão.

## Limites atuais

Menu automático, respostas Gemini/OpenAI, estoque, saldos, campanhas, retenção e opt-out pelo canal
real não estão habilitados. As regras de domínio e os testes não equivalem à integração operacional.
Cobrança automática continua proibida pela decisão do proprietário.

Drive permite consultar a fonte e validar um download temporário; Firebird permite diagnóstico das
ferramentas locais. Restauração, leitura de tabelas e importação Consumer permanecem pendentes.

## Validação do artefato pela engenharia

Complemento operacional de 2026-10-16, [ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md):
consulta financeira própria autorizada na loja ativa. Novo backup foi preparado e importado pela
restauração isolada, com os 12 grupos reconciliados em contagem e origem nativa de 16/10/2026 às
00:55:27 (São Paulo). O perfil correto do Windows permitiu abrir o cofre sem trocar credenciais.
Nenhuma mensagem real foi enviada. Contagens e origem não equivalem à reconciliação dos valores.

Para ensaiar no celular cadastrado de forma única, solicitar SALDO e ÚLTIMAS 10 COMPRAS. O resumo
mostra posições, tickets e datas, sem valores/itens. Responder 1–10 abre a compra escolhida; outra
posição continua disponível após o detalhe. MENU abandona a seleção. `DETALHES ticket` também
permanece disponível. Conferir saldo e histórico com o Consumer. Número sem
vínculo ou compartilhado deve encaminhar à equipe sem valores. Preservar pausas humanas anteriores.
O aplicativo usa a projeção importada; backups diários precisam ser preparados/importados para
atualizá-la. O monitor do Drive só verifica metadados.

No ensaio posterior de 2026-10-16, a consulta do aparelho foi bloqueada porque o telefone verificado
correspondia a dois cadastros ativos, apesar da origem vigente. A mensagem foi corrigida para pedir
conferência do cadastro em vez de atribuir a falha à atualização. Nenhum valor divulgado, cadastro
mesclado ou telefone alterado automaticamente. A definição humana posterior está no
[ADR-0031](../decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md): ignorar excluídos e usar
DATAINSERT mais recente comprovado e único. Sem data válida ou em empate, manter bloqueio.
Complemento local preservou snapshot/origem/importação e liberou saldo/histórico em consulta
interna, sem enviar mensagens. Reabrir a compilação atual, enviar MENU → 4 → 2, escolher uma
posição existente e conferir detalhe; depois MENU → 4 → 1 para saldo. Conferir cadastro e valores
no Consumer. Não registrar dados reais aqui; pausas humanas existentes permanecem.

Gere o instalador local sem publicar uma release:

```powershell
npm run verify
npm run dist -- --publish never
$env:VHUB_E2E_EXECUTAVEL = (Resolve-Path 'release/win-unpacked/Painel vHUB.exe').Path
try { npx playwright test } finally { Remove-Item Env:VHUB_E2E_EXECUTAVEL }
```

O E2E usa um perfil temporário exclusivo, fecha o app e remove somente esse perfil. Ele não pareia
contas nem envia mensagens. Os casos P-01 a P-08 continuam exigindo observação dos celulares.
O pacote local ainda não comprova instalação/desinstalação, assinatura ou recuperação em outra máquina.

## Evidências de 2026-10-01

A revisão também cobre comandos de conexão concorrentes, fechamento durante inicialização,
QR antigo concluído fora de ordem e preservação da sessão diante de identificador inválido.
Na fonte Consumer, o download manual está vinculado ao arquivo que a tela apresentou.

| Verificação                                     | Resultado observado                                             |
| ----------------------------------------------- | --------------------------------------------------------------- |
| `npm run verify`                                | Aprovado; 186 testes e nenhuma violação arquitetural            |
| E2E de `release/win-unpacked/Painel vHUB.exe`   | 9/9 aprovados; `app.isPackaged` confirmado                      |
| Tela operacional                                | Um bloco WhatsApp, ação de QR e cofre Gemini/OpenAI verificados |
| QR real no executável empacotado                | Gerado sem parear conta ou enviar texto                         |
| Identificador inválido durante QR real          | Erro retornado e sessão anterior preservada                     |
| Desconectar e fechar durante nova inicialização | Concluídos; zero navegadores do smoke restantes                 |
| Perfil temporário do smoke                      | Removido após fechamento; sessão do proprietário não utilizada  |
| `npm audit --omit=dev --audit-level=high`       | Zero vulnerabilidades reportadas                                |
| `npm run dist -- --publish never`               | Instalador NSIS x64 gerado localmente; sem publicação           |
| Assinatura Authenticode                         | Ausente; pacote de piloto local                                 |
| P-01 e P-02 nos celulares                       | Aprovados pelo operador: pareamento e envio unitário observados |
| P-03 a P-08 nos celulares                       | Ainda pendentes de observação pelo proprietário                 |

Instalador: `release/Painel vHUB-0.1.0-x64.exe` (105.315.388 bytes).
SHA-256 desta compilação:
`AC64BC4660FF4917813DD5D45C14200416262019F3F0256BD6DE9F16AADAF0C2`.
Recompilar altera a evidência: validar novamente o artefato antes de atualizar este registro.

## Piloto de 2026-12-03 e hotfix 0.1.1

No perfil isolado, o operador confirmou o recebimento único dos textos `Teste vHUB 01` e
`Teste vHUB 02`, sem reenvio do primeiro após reconexão. A resposta recebida elevou o contador de
entradas; esse contador não atribui uma conversa específica. Desconectar bloqueou o envio, reabrir
restaurou a sessão sem QR e uma segunda abertura não criou outra instância. O comando `cardapio`
entregou a imagem de teste com a legenda publicada. Nenhum telefone, QR ou conteúdo de conversa foi
registrado neste arquivo.

O backup de 03/12/2026, 07:37:09 (São Paulo), foi baixado e validado por SHA-256. A restauração
isolada com a credencial local confirmou 386 contatos e 649 produtos brutos. A projeção no perfil de
teste exibiu 373 clientes e 621 produtos nas telas. A consulta de saldo e compras ficou desativada
por decisão do proprietário até a conciliação dos valores com o Consumer.

O botão de validação não passava a credencial protegida ao restaurador. O hotfix 0.1.1 corrige essa
passagem; um perfil temporário confirmou validação, importação e as mesmas contagens no executável
empacotado. `npm run verify` passou com 1.405 testes. O instalador local permanece sem assinatura
Authenticode e não foi publicado.

## Importação na configuração — 0.1.2

O perfil instalado tinha a pasta do Drive salva e um snapshot baixado, mas não tinha credencial
Consumer no cofre nem projeção local de clientes e produtos. O instalador 0.1.2 passa a importar
automaticamente quando a pasta e a credencial protegida estiverem configuradas, em qualquer ordem.
O botão **Atualizar dados agora** repete a operação; a verificação diária tenta baixar novas cópias.
Se o hash do backup já estiver projetado, a restauração e a extração são dispensadas. As ferramentas
manuais ficaram em **Ferramentas técnicas de diagnóstico**.

Para configurar: abra **Fonte Consumer**, informe a pasta em **Salvar pasta e importar**, depois
informe a credencial Firebird no campo protegido. Confira as datas do backup e as listas de clientes
e produtos. O link público, sozinho, não permite abrir o backup Firebird. Não salve a senha no Drive.
Se houver falha, a projeção anterior permanece; verifique a credencial e use **Atualizar dados agora**.
O vHUB continua usando snapshots do Drive, sem conexão permanente ao banco Firebird de produção.

Artefato local: `release/Painel-vHUB-0.1.2-x64.exe`, SHA-256
`323D678559E32BB5669E0D2CB6C5F9B8BEAD3BEEFD9F8A81F2B2E23D6A1FE113`. O executável
empacotado passou nos 12 testes smoke com perfil isolado. A assinatura Authenticode está ausente.

## Credencial padrão no backup isolado — 0.1.3

O proprietário autorizou tentar a credencial pública padrão do Firebird quando não houver
credencial personalizada no cofre. A tentativa ocorre somente na cópia temporária do backup.
Se falhar, a pasta permanece salva e a interface pede a credencial personalizada. A operação de
baixar, restaurar e importar tem limite de espera compatível com a duração real do trabalho.

No executável empacotado, um perfil temporário sem credencial salvou apenas a pasta real do Drive,
importou 376 clientes e 621 produtos e manteve o cofre vazio. A consulta financeira ficou
desativada nesse ensaio. O perfil instalado do operador não foi alterado por esse teste.

Artefato local: `release/Painel-vHUB-0.1.3-x64.exe`, SHA-256
`665C4A579CFD89253E3F8E4FABC98789FEE16673008FB1A1F40197B83F405F19`. O pacote final passou
nos 12 testes smoke. A assinatura Authenticode está ausente.
