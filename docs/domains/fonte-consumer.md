# Fonte Consumer e sincronização de backup

- **Status:** consulta, staging, restauração, extração, projeção SQLite e consulta visual local implementados
- **Dono:** domínio Consumer
- **Decisão de origem:** [ADR-0007](../decisions/0007-consumer-source.md)
- **Evidência:** fluxo em produção do legado, analisado somente para leitura
- **Limite:** nenhum backup real foi incluído no Git ou enviado para ferramentas externas

## Seleção por consulta — fundação V2

`FonteConsultaConsumer` declara loja, identificador da fonte, tipo, versão homologada do schema,
finalidades e validade máxima. `criarSeletorFonteConsumer` centraliza a escolha para endereço
cadastrado e catálogo. Cada resultado conserva consulta, origem e data efetiva, distinguindo
encontrado, ausente, indisponível, vencido e incompatível. A validação dos dados encontrados
pertence ao caso de uso e é obrigatória; financeiro permanece nas portas e regras existentes.

Somente indisponibilidade explicitamente classificada permite consultar a contingência.
Ausência, exclusão, identidade ambígua, schema divergente, data futura, fonte vencida e erro
desconhecido bloqueiam o uso, mesmo com backup disponível. Contexto é revalidado antes e após
a espera; mudança de loja ou revisão de identidade impede aplicar uma resposta antiga.

O incremento possui contratos, seleção e fakes testados. Ainda não está conectado à interface,
à projeção existente ou a um leitor Firebird vivo. Não altera o fluxo de importação atual.

## Atualização por backup

Preservar a atualização automática já usada na operação: cada loja informa sua própria pasta do
Google Drive e o painel importa o backup válido mais recente. Quando uma leitura Firebird autorizada
existir, o Drive funciona como fallback se essa fonte estiver indisponível ou desligada.

## Regras confirmadas

| ID         | Regra                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONS-001` | O link da pasta pertence à configuração da loja; nunca é constante, exemplo ou padrão global.                                                                             |
| `CONS-002` | A sincronização automática aceita uma pasta do Google Drive configurada pelo cliente.                                                                                     |
| `CONS-003` | O sistema seleciona somente arquivos de backup Firebird ou `.fbconsumer` suportados.                                                                                      |
| `CONS-004` | Entre candidatos válidos, o backup com data operacional mais recente é selecionado.                                                                                       |
| `CONS-005` | O mesmo arquivo e versão não são importados novamente.                                                                                                                    |
| `CONS-006` | Hash e metadados identificam duplicidade e impedem regressão para snapshot mais antigo.                                                                                   |
| `CONS-007` | Falha de consulta, download ou importação preserva o último snapshot válido.                                                                                              |
| `CONS-008` | Estado deve distinguir última verificação, última sincronização válida e erro atual.                                                                                      |
| `CONS-009` | Drive pode assumir como fallback quando Firebird estiver indisponível ou desabilitado.                                                                                    |
| `CONS-010` | Nenhuma falha de fonte pode apagar ou invalidar silenciosamente dados já confirmados.                                                                                     |
| `CONS-011` | O intervalo padrão do MVP é 30 minutos e pode ser configurado por loja.                                                                                                   |
| `CONS-012` | O MVP aceita pasta pública compartilhada por link, com aviso claro sobre o acesso.                                                                                        |
| `CONS-013` | Consulta financeira aceita origem verificável até 48 horas; acima disso, data desconhecida ou futura bloqueiam divulgação.                                                |
| `CONS-014` | Download, extração, importação e alteração no Drive não renovam a validade do backup.                                                                                     |
| `CONS-015` | Acompanhamento consulta metadados a cada 24 horas, persiste a agenda e retoma o que venceu ao reabrir o aplicativo.                                                       |
| `CONS-016` | Backup remoto vencido, data ausente, falha ou nova versão pendente geram aviso; na abertura, configuração e credencial salvas acionam uma tentativa segura de importação. |

## Baseline caracterizado no legado

Complementos de 2026-10-10: `CONS-017` preserva celular, principal, recados e WhatsApp separados;
perfil administrativo não exige telefone. `CONS-018` permite completar campos omitidos do mesmo
backup somente com checksum, IDs, contagens e campos originais idênticos; divergência faz rollback.
`CONS-019` impede regravar financeiro ou renovar data/validade ao complementar telefones.
O [ADR-0021](../decisions/0021-comanda-cozinha-endereco-e-pagamento.md) acrescenta `CONS-020`:
completar endereço omitido com as mesmas invariantes, sem sobrescrever qualquer campo confirmado.

- intervalo padrão de verificação: 30 minutos;
- faixa técnica existente: 1 a 1.440 minutos;
- extensões aceitas: `.fbconsumer`, `.fb`, `.fbk`, `.gbk`, `.bak` e `.backup`;
- data preferencial: timestamp no nome `Bkp...`; fallback para data de modificação do Drive;
- limite de download existente: 2 GB;
- uma execução automática concorrente é ignorada; execução manual concorrente retorna erro;
- pasta pública com listagem incompleta é recusada em vez de escolher um arquivo potencialmente
  antigo;
- parâmetros e chaves da URL não são registrados em mensagens de erro ou diagnóstico.

O baseline é evidência para migração, não autorização para copiar a implementação antiga sem revisão.

## Incremento executável atual

O fluxo atual valida a fonte e permite preparar a cópia bruta, sem abrir nem modificar o Consumer:

- a pasta pública é informada pelo operador e permanece configuração da loja, sem URL embutida;
- a consulta lê metadados, filtra somente extensões suportadas e identifica o candidato mais recente;
- a validação explícita baixa em streaming para arquivo temporário, calcula bytes e SHA-256 e o remove;
- a ação explícita de preparar snapshot baixa o arquivo confirmado para staging isolado da loja;
- o staging usa diretório derivado do identificador opaco da loja, nomeia o arquivo pelo SHA-256 e mantém a cópia bruta mais recente e, por até sete dias, a anterior;
- repetição do mesmo SHA-256 é idempotente e não cria outra cópia no manifesto local;
- exclusões bloqueadas ficam registradas no manifesto e são retomadas na próxima inicialização;
- o aplicativo cancela e aguarda o download em andamento ao fechar; a recuperação remove arquivos
  parciais deixados por encerramento forçado;
- a restauração explicitamente solicitada usa `gbak` local em modo somente leitura, timeout e
  cancelamento; seu banco temporário é removido ao concluir;
- o executor `isql` consulta grupos somente depois de aprovar o inventário de schema; o parser tipado
  da saída `SET LIST` converte números, datas, booleanos e nulos;
- o contrato de schema compara metadados da cópia isolada com os doze grupos caracterizados no legado,
  antes de qualquer consulta de cliente, compra, produto ou saldo;
- a projeção SQLite exige os doze grupos completos, revalida o schema, recusa chaves duplicadas e
  grava todos os registros em uma única transação;
- cada snapshot guarda checksum, origem, momento de extração, schema e contagens; somente passa a
  `fechado` depois que as contagens persistidas reconciliam com a extração;
- a mesma loja e checksum são idempotentes; qualquer erro faz rollback sem alterar o último snapshot fechado;
- a projeção persiste em banco separado do estado operacional e ainda não habilita campanhas nem envio;
- Clientes e Produtos consultam somente o último snapshot fechado: exibem data, checksum abreviado e
  estado vazio explícito quando a loja ainda não importou dados;
- o perfil do cliente reúne contato, as últimas dez compras com itens e as últimas dez movimentações
  de conta-corrente; catálogo expõe nome, categoria, preço, estoque e situação;
- a credencial Firebird é configurada por loja no cofre protegido do Windows; a instalação pode manter
  uma credencial principal e uma de fallback, ambas entregues somente aos subprocessos temporários;
- nenhuma senha Consumer é incluída no código, em backup portátil, diagnóstico ou log;
- o diagnóstico local procura as ferramentas `gbak` e `isql` compatíveis no Windows;
- a descoberta de ferramentas não solicita credencial, não inicia subprocesso e não se conecta ao
  Firebird;
- falhas são apresentadas como diagnóstico e não alteram o último snapshot confirmado.

Essa superfície implementa o pipeline isolado e a projeção; sua reconciliação contra backup real
continua sendo um gate operacional. O [ADR-0034](../decisions/0034-atualizacao-automatica-consumer-e-rascunho.md)
autoriza uma tentativa de importação na abertura; a verificação diária continua separada.

O acompanhamento é salvo em Fonte Consumer por loja. A verificação usa somente metadados da pasta
pública e não abre o Consumer. O painel distingue data do backup no Drive, origem importada e última
verificação; oferece checagem manual, alerta visual e notificação do Windows quando suportada.
A agenda sobrevive ao reinício; não executa com o aplicativo fechado.

A origem atual é extraída do timestamp `Bkp...` do nome recebido do Drive, inclusive do cabeçalho
do download de arquivo direto. Datas de calendário inválidas são recusadas. `modifiedTime` pode
ajudar a selecionar arquivos, mas não libera o financeiro. Sem origem verificável, o bloqueio
permanece. A migração SQLite aditiva conserva snapshots antigos com origem desconhecida e sem
renovação por checksum idêntico. Eles continuam visíveis para conferência administrativa.

Complemento de 2026-10-16, [ADR-0030](../decisions/0030-consulta-financeira-e-origem-backup-manual.md):
`CONS-021` aceita também a data nativa do cabeçalho Firebird 10/11, validado e limitado a 512 bytes.
Essa origem tem prioridade sobre o nome da cópia. Backups manuais podem ter data verificável após
preparação/importação, sem usar upload, download ou conexão como prova de frescor. Convenção de origem
São Paulo (-03:00), desde 2020; outro fuso/formato exige decisão própria. Snapshots fechados não são
regravados: checksum idêntico permanece idempotente, inclusive com projeção antiga sem data.
O monitor remoto só lê metadados e orienta verificar o arquivo.

Em 2026-09-29, a consulta real da pasta autorizada selecionou corretamente o backup mais recente por
metadados, sem download, e o diagnóstico local encontrou um par `gbak`/`isql` do Firebird 4.

Em 2026-09-30, a validação explícita de download em streaming também foi concluída contra a mesma
fonte: tamanho e SHA-256 são calculados, e o arquivo temporário é removido antes de devolver o
resultado. A ação posterior de preparar snapshot preserva a cópia bruta validada localmente; ela não
restaura backup nem lê tabelas Consumer.

A validação manual baixa o arquivo identificado nos metadados exibidos, não seleciona novamente
a pasta no clique de download. Alterar o link invalida a seleção e o hash anteriores; o campo fica
bloqueado enquanto a operação está em andamento. Falhas da ponte IPC liberam a tela com erro legível.

## Fluxo operacional alvo

### Atualização na abertura

O [ADR-0034](../decisions/0034-atualizacao-automatica-consumer-e-rascunho.md) substitui somente a
parte manual do `CONS-016`: ao abrir, com pasta Drive e credencial protegida já salvas para a loja
ativa, o vHUB tenta baixar, conferir hash, restaurar isoladamente, extrair e projetar o backup. Não
há senha padrão no código nem acesso ao Firebird de produção. Falha, fechamento ou troca de loja
preservam o último snapshot fechado; o aviso não contém link, usuário, senha ou dados de clientes.
Sem os dois dados salvos, permanece apenas a verificação de metadados. A atualização não renova a
origem do backup e não substitui a reconciliação financeira.

### Correção dos telefones importados

O [ADR-0017](../decisions/0017-retomada-bot-e-telefones-consumer.md) registra esta correção de
completude. A extração inclui `FONECELULAR`, `FONEPRINCIPAL`, `FONERECADOS` e `WHATSAPPID`.
A lista prefere celular e depois principal, sem converter recados em número próprio. O perfil
mostra campos separados e permanece acessível por ID quando todos estão vazios.

Como exceção restrita à idempotência de CONS-005, reextrair a mesma cópia validada pode completar
somente campos de contato omitidos nas versões anteriores. A migração v3 adiciona uma tabela
auxiliar: base e metadados fechados não mudam. Complemento divergente ou mudança em campo original
faz rollback de toda a operação, inclusive dos contatos já inseridos nessa tentativa.
Outra execução idêntica não duplica complementos nem renova validade.

Financeiro exige vínculo único entre contatos ativos por telefone verificado da conversa:
celular, principal ou associação nativa WhatsApp; recados não participa. Não se adivinha telefone
por nome, ID ou compra. Dados ausentes no backup permanecem ausentes.

### Endereço cadastrado para pedido

Extração de CONTATOS inclui `ENDERECO`, `NUMERO`, `BAIRRO`, `COMPLEMENTO`, `CIDADE`, `UF`, `CEP` e
`REFERENCIA`, já caracterizados no extrator legado somente leitura. Backup de schema incompatível
continua recusado antes das consultas. Reimportar cópia autorizada completa dados antes omitidos,
preservando os telefones no sidecar existente; nenhuma tabela financeira, base fechada, data ou
contagem é regravada. Testes cobrem complemento posterior a telefone, idempotência e divergência.

Consulta mínima de endereço lê somente contatos do snapshot fechado, não compras/saldos. Exige
telefone próprio verificado atual e vínculo único de cliente ativo/visível; não usa recados, nome,
LID ou associação administrativa como autoridade. Origem ausente/futura/vencida acima de 48 horas
não fornece endereço. Campo rua ausente, controles ou composição acima de 240 caracteres exigem
informação pelo cliente. Uso, confirmação e validade na outbox pertencem a
[Pedidos assistidos](pedidos-assistidos.md); endereço não é enviado à IA.

### Catálogo mínimo para atendimento

O [ADR-0022](../decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md) permite consultar
somente nomes visíveis/ativos de produtos do snapshot fechado da loja, com origem vigente até 48h.
Não lê grupos de clientes, compras ou financeiro nessa consulta; o DTO não expõe estoque/preço.
Nome exato ou prefixo de palavra identifica até cinco resultados; Real/Moeda/TRX/TRX1 continuam
filtrados. Um produto cadastrado com estoque zero ainda pode constar como **registro habitual**,
nunca anunciado disponível ou oferecido como estoque atual. Fonte desconhecida/futura/vencida não
libera nomes. Mensagem/resultados e histórico de pedido pertencem ao dono de Pedidos assistidos.

Consulta própria pode ser repetida diariamente enquanto a origem permanecer vigente; conexão,
verificação de metadados, download ou reimportação não renovam data do saldo. Firebird vivo não
está conectado e não se habilita por inferência; autorizar nova fonte exige contrato de leitura/frescor.

### Etapas

1. a loja informa e valida sua fonte de backup;
2. o sistema consulta os metadados disponíveis sem importar conteúdo ainda;
3. o backup válido mais recente é selecionado de forma determinística;
4. o arquivo é baixado para staging isolado; falhas e recuperação limpam arquivos parciais;
5. tamanho, extensão, data e hash são validados;
6. a cópia bruta validada e o manifesto local respeitam a retenção de último e anterior;
7. o backup é restaurado em modo somente leitura e normalizado em área separada de extração;
8. somente um snapshot consistente substitui a projeção local anterior;
9. em qualquer falha, o snapshot anterior continua disponível com aviso de desatualização.

## Uso como fallback

O fallback não significa misturar fontes durante a mesma operação. Cada atualização registra a fonte
usada. A futura leitura Firebird precisa falhar de forma classificada ou ser desligada explicitamente
antes de o fluxo consultar o Drive. O retorno ao Firebird também exige nova validação, sem descartar o
snapshot confirmado.

## Criação do cadastro para seleção financeira

Complemento `CONS-022`, autorizado em 2026-10-16 no
[ADR-0031](../decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md): importar DATAINSERT como
criação do contato para seleção financeira de duplicados ativos. A coluna é obrigatória no schema
de origem; versões sem ela falham antes da extração. Mesmo checksum só complementa campos de contato
antes ausentes, mantendo IDs, quantidade, campos confirmados, snapshot, origem e importação.
O complemento não modifica valores financeiros nem renova validade.

## Expansões futuras

- integração autenticada com Google Drive;
- acionamento autenticado da importação transacional pela interface, sem credencial Firebird embutida;
- atualização agendada fora do aplicativo aberto;
- erros de Firebird que ativam fallback automaticamente;
- momento e confirmação necessários para retornar do Drive ao Firebird;
- limites por versão do Consumer e política para mudanças de schema.

O link real fornecido pelo proprietário comprova o formato operacional, mas não entra no Git, em
fixtures ou como padrão do produto. Testes devem usar metadados e conteúdo sanitizados, sem PII.
