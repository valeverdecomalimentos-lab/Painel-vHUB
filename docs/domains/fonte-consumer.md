# Fonte Consumer e sincronização de backup

- **Status:** consulta, staging, restauração, extração, projeção SQLite e consulta visual local implementados
- **Dono:** domínio Consumer
- **Decisão de origem:** [ADR-0007](../decisions/0007-consumer-source.md)
- **Evidência:** fluxo em produção do legado, analisado somente para leitura
- **Limite:** nenhum backup real foi incluído no Git ou enviado para ferramentas externas

## Objetivo

Preservar a atualização automática já usada na operação: cada loja informa sua própria pasta do
Google Drive e o painel importa o backup válido mais recente. Quando uma leitura Firebird autorizada
existir, o Drive funciona como fallback se essa fonte estiver indisponível ou desligada.

## Regras confirmadas

| ID         | Regra                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------- |
| `CONS-001` | O link da pasta pertence à configuração da loja; nunca é constante, exemplo ou padrão global. |
| `CONS-002` | A sincronização automática aceita uma pasta do Google Drive configurada pelo cliente.         |
| `CONS-003` | O sistema seleciona somente arquivos de backup Firebird ou `.fbconsumer` suportados.          |
| `CONS-004` | Entre candidatos válidos, o backup com data operacional mais recente é selecionado.           |
| `CONS-005` | O mesmo arquivo e versão não são importados novamente.                                        |
| `CONS-006` | Hash e metadados identificam duplicidade e impedem regressão para snapshot mais antigo.       |
| `CONS-007` | Falha de consulta, download ou importação preserva o último snapshot válido.                  |
| `CONS-008` | Estado deve distinguir última verificação, última sincronização válida e erro atual.          |
| `CONS-009` | Drive pode assumir como fallback quando Firebird estiver indisponível ou desabilitado.        |
| `CONS-010` | Nenhuma falha de fonte pode apagar ou invalidar silenciosamente dados já confirmados.         |
| `CONS-011` | O intervalo padrão do MVP é 30 minutos e pode ser configurado por loja.                       |
| `CONS-012` | O MVP aceita pasta pública compartilhada por link, com aviso claro sobre o acesso.            |

## Baseline caracterizado no legado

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

Essa superfície comprova acesso à pasta, integridade de transporte, staging local e restauração
efêmera. Ela não comprova compatibilidade do schema, extração nem importação Consumer. O agendamento de
30 minutos só será ativado quando a substituição transacional e a recuperação estiverem completos.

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

## Expansões futuras

- integração autenticada com Google Drive;
- acionamento autenticado da importação transacional pela interface, sem credencial Firebird embutida;
- tempo máximo em que um snapshot pode permanecer desatualizado;
- erros de Firebird que ativam fallback automaticamente;
- momento e confirmação necessários para retornar do Drive ao Firebird;
- limites por versão do Consumer e política para mudanças de schema.

O link real fornecido pelo proprietário comprova o formato operacional, mas não entra no Git, em
fixtures ou como padrão do produto. Testes devem usar metadados e conteúdo sanitizados, sem PII.
