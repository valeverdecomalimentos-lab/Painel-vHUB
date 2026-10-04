# Piloto real com dois celulares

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
