# Fonte Consumer e sincronização de backup

- **Status:** regras aceitas para o MVP de D-03
- **Dono:** domínio Consumer
- **Decisão de origem:** [ADR-0007](../decisions/0007-consumer-source.md)
- **Evidência:** fluxo em produção do legado, analisado somente para leitura
- **Limite:** nenhum backup real foi aberto, copiado ou enviado para ferramentas externas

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

## Fluxo operacional alvo

1. a loja informa e valida sua fonte de backup;
2. o sistema consulta os metadados disponíveis sem importar conteúdo ainda;
3. o backup válido mais recente é selecionado de forma determinística;
4. o arquivo é baixado para uma área temporária isolada;
5. tamanho, extensão, data e hash são validados;
6. o backup é extraído e normalizado em staging;
7. somente um snapshot consistente substitui a projeção local anterior;
8. o arquivo temporário é removido e o resultado fica auditável;
9. em qualquer falha, o snapshot anterior continua disponível com aviso de desatualização.

## Uso como fallback

O fallback não significa misturar fontes durante a mesma operação. Cada atualização registra a fonte
usada. A futura leitura Firebird precisa falhar de forma classificada ou ser desligada explicitamente
antes de o fluxo consultar o Drive. O retorno ao Firebird também exige nova validação, sem descartar o
snapshot confirmado.

## Expansões futuras

- integração autenticada com Google Drive;
- tempo máximo em que um snapshot pode permanecer desatualizado;
- erros de Firebird que ativam fallback automaticamente;
- momento e confirmação necessários para retornar do Drive ao Firebird;
- limites por versão do Consumer e política para mudanças de schema.

O link real fornecido pelo proprietário comprova o formato operacional, mas não entra no Git, em
fixtures ou como padrão do produto. Testes devem usar metadados e conteúdo sanitizados, sem PII.
