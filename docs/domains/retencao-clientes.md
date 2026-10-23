# Retenção orientada por comportamento de compra

- **Status:** perfil comportamental e caderno local implementados; retenção autônoma não conectada
- **Dono:** domínio de relacionamento e retenção
- **Evidência:** histórico Consumer e cálculos existentes no legado, analisados somente para leitura
- **Limite:** identificar oportunidade não autoriza criar ou enviar mensagem

## Objetivo

Identificar clientes que podem se beneficiar de um lembrete relevante, usando o próprio histórico de
compras como evidência. O sistema deve reduzir disparos em massa e priorizar contatos com contexto,
produto e momento compatíveis com o comportamento observado.

## Perfil implementado

O [ADR-0040](../decisions/0040-perfis-comportamentais-e-campanhas-manuais.md) implementa a análise
local de todo o histórico fechado disponível no snapshot, preservando dez compras na consulta curta.
O modal do cliente mostra quantidade, primeira/última compra, valores conhecidos, ticket médio,
ausência, média/mediana dos intervalos, dias/horários em São Paulo, produtos e categorias. Exclui
registros removidos e datas inválidas/futuras; uma compra conta uma ocorrência por produto.

Três compras sustentam avaliação inicial e duas ocorrências indicam recorrência. Ausência superior
a 1,5 vez a mediana positiva gera sinal para acompanhamento, sem autorização de envio. O caderno
oferece texto neutro para revisão/cópia somente com recorrência e catálogo/fonte verificáveis.
Histórico e identificação não vão à IA. Campanhas promocionais são revisadas e liberadas pelo
operador conforme o documento de Campanhas; essa tela não agenda retenção personalizada.

## Dados disponíveis no legado

- primeira e última compra;
- quantidade de compras, valor total e ticket médio;
- média de dias entre compras;
- produtos e categorias mais comprados por quantidade e valor;
- pedidos e itens cancelados;
- forma de pagamento e canal de atendimento mais frequentes;
- histórico de pedidos com data, hora, itens, quantidade e origem;
- dias da semana e faixas de horário mais frequentes;
- combinações recorrentes de produto e dia da semana;
- estado ativo do cliente e disponibilidade de telefone.

Esses dados permitem derivar sinais localmente. A IA não precisa receber o histórico bruto completo.

## Regras confirmadas

| ID        | Regra                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------- |
| `RET-001` | Oportunidade de retenção é uma sugestão auditável, nunca autorização automática de envio.       |
| `RET-002` | Cálculos ignoram pedidos e itens cancelados.                                                    |
| `RET-003` | Recência compara a última compra com o comportamento anterior do próprio cliente.               |
| `RET-004` | Frequência considera intervalos entre compras e quantidade de ocorrências observadas.           |
| `RET-005` | Afinidade de produto exige evidência no histórico do cliente.                                   |
| `RET-006` | Dia e horário preferidos derivam de compras reais, preservando o horário local da loja.         |
| `RET-007` | Produto sugerido precisa estar ativo e presente em snapshot suficientemente recente.            |
| `RET-008` | Preço, estoque ou disponibilidade ausente são tratados como desconhecidos, nunca inventados.    |
| `RET-009` | A IA pode combinar e explicar sinais, mas não substitui consentimento, supressão ou frequência. |
| `RET-010` | Cada oportunidade registra dados de origem, regras, evidências, confiança e validade.           |
| `RET-011` | Cliente inativo, sem contato válido ou suprimido não entra em fila de abordagem.                |
| `RET-012` | Falha ou ausência de IA não interrompe cálculo, revisão humana ou demais automações.            |

## Sinais derivados

### Recência e ritmo

- dias desde a última compra;
- média e mediana de dias entre compras;
- atraso absoluto e atraso relativo ao ritmo histórico;
- quantidade de compras que sustentam o padrão;
- tendência recente de aumento ou redução do intervalo.

### Preferência de produto

- quantidade, valor e número de pedidos por produto;
- participação do produto nas compras do cliente;
- última compra do produto;
- intervalo típico entre compras do produto;
- produtos comprados juntos;
- categoria preferida quando o item exato não possui evidência suficiente.

### Momento provável

- dias da semana mais frequentes;
- faixas de horário mais frequentes;
- combinação produto/dia;
- distância até o próximo momento esperado;
- feriado, indisponibilidade ou snapshot desatualizado como redutores de confiança.

## Exemplo operacional

Um cliente está há três ou mais dias sem comprar. Seu histórico mostra compras recorrentes de galão
de água e banana, principalmente às sextas-feiras. O sistema pode gerar uma oportunidade quando:

1. três dias representam atraso relevante para o ritmo desse cliente;
2. existem ocorrências suficientes para sustentar produto e dia;
3. o produto continua ativo no snapshot atual;
4. a política permite contato para retenção;
5. não existe supressão, silêncio, contato recente ou outra campanha concorrente.

“Três dias” é exemplo configurável, não limite global. Para um cliente semanal, o gatilho pode depender
do dia esperado; para outro com compras mensais, três dias sem compra não representam abandono.

## Fluxo de decisão

```text
snapshot válido
  -> perfil comportamental local
  -> sinais determinísticos
  -> oportunidade com evidências
  -> consentimento, supressão e limite de frequência
  -> revisão humana ou automação autorizada
  -> IA redige mensagem usando contexto mínimo
  -> validação final de produto, preço e política
  -> fila auditável de envio
```

A ordem é obrigatória. A IA não recebe uma lista indiscriminada de clientes para decidir quem deve ser
contatado.

## Saída mínima de uma oportunidade

```text
loja
cliente
finalidade
snapshot de origem
data da última compra
dias sem compra
ritmo histórico
produtos candidatos
dia e horário prováveis
evidências por sinal
confiança calculada
validade da oportunidade
motivos de bloqueio
versão das regras
```

Telefone, documento e histórico completo não fazem parte dessa saída analítica por padrão.

## Parâmetros iniciais aceitos

- mínimo de três compras válidas para formar perfil;
- duas ocorrências para recorrência de produto ou dia;
- finalidade `retencao_personalizada` separada de atendimento e cobrança;
- oportunidade válida por 48 horas e recalculada após mudança material;
- no máximo um contato proativo por cliente a cada 14 dias;
- janela padrão das 09:00 às 18:00 no timezone da loja;
- aprovação humana antes do envio;
- opt-out imediato e reentrada somente por manifestação explícita;
- produto sem preço ou disponibilidade confirmada não vira oferta.

Confiança continua visível para priorização, mas não substitui as regras mínimas nem autoriza envio.
