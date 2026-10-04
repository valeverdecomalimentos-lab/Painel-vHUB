# Instalação e contexto operacional

- **Status:** regra aceita para o escopo de D-01
- **Dono:** domínio de instalação
- **Decisão de origem:** [ADR-0005](../decisions/0005-installation-scope.md)
- **Limite:** autoriza somente a identidade opaca persistida da loja ativa para isolar a sessão QR;
  não autoriza cadastro, troca real de loja, filas, credenciais ou dados por loja

## Objetivo

Definir as regras já confirmadas para identificar a loja que está operando em uma instalação do
Painel vHUB. As demais regras de configuração continuam condicionadas às decisões abertas.

## Termos

- **instalação:** aplicativo instalado em um computador de uma empresa cliente;
- **loja configurada:** perfil de operação pertencente à instalação;
- **loja ativa:** única loja autorizada a executar operações naquele momento;
- **contexto operacional:** identificação explícita da loja usada por dados, sessões, filas,
  automações, logs e diagnóstico.

## Regras aceitas

| ID         | Regra                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `INST-001` | Uma instalação pode manter mais de uma loja configurada.                                       |
| `INST-002` | No máximo uma loja pode estar ativa por vez.                                                   |
| `INST-003` | A loja ativa deve permanecer visível durante a operação.                                       |
| `INST-004` | A troca de loja deve ser explícita; não existe operação simultânea entre lojas.                |
| `INST-005` | Dados, credenciais, sessões, filas, backups, logs e diagnóstico pertencem ao contexto da loja. |
| `INST-006` | Antes da troca, jobs e adapters do contexto anterior devem ser suspensos ou encerrados.        |
| `INST-007` | Nenhuma operação pendente pode continuar usando o contexto anterior após a troca.              |

## Cenários verificáveis

### Instalação com uma loja

1. a instalação possui uma loja configurada;
2. essa loja é apresentada como ativa;
3. toda superfície operacional identifica a mesma loja.

### Instalação com várias lojas

1. a instalação pode listar mais de uma loja configurada;
2. somente uma delas recebe o estado ativo;
3. não existem duas filas, sessões ou operações executando simultaneamente para lojas distintas.

### Troca de contexto

1. o operador solicita a troca explicitamente;
2. o sistema valida se o contexto atual pode ser suspenso com segurança;
3. jobs e adapters do contexto atual são suspensos ou encerrados;
4. somente depois disso a nova loja se torna ativa;
5. cabeçalho, identidade, dados e diagnóstico passam a indicar o novo contexto.

## Fora deste incremento

- armazenamento das lojas configuradas;
- cadastro e seleção explícita de várias lojas no painel;
- credenciais, filas, backups e dados por loja;
- troca real enquanto WhatsApp, Consumer ou campanhas estiverem ativos;
- comportamento financeiro, política de envio e retenção de dados.

`ContextoOperacionalLocal` persiste apenas o UUID opaco da loja ativa do piloto. O processo principal
usa esse UUID para separar o `LocalAuth` da sessão WhatsApp sem receber texto do renderer. Uma futura
troca real deverá serializar o encerramento dos adapters, persistir a nova loja ativa e só então
liberar novos comandos, conforme `INST-004` a `INST-007`.
