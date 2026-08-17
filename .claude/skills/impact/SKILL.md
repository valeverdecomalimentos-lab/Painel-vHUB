---
name: impact
description: Executa o ritual de analise de impacto do Codice secao 67 antes de qualquer alteracao estrutural. Use ANTES de renomear, mover, remover ou alterar assinatura de qualquer simbolo, modulo, contrato, canal IPC ou tabela. Tambem use quando o usuario pedir "posso mexer em X", "o que quebra se eu mudar X", "quem usa X".
---

# Analise de impacto (§67 — IMPACT BEFORE CHANGE)

O Códice é explícito: _"Nenhuma alteração estrutural deve ser feita sem análise de impacto."_

Execute **na ordem**. Não pule etapas porque a mudança "parece pequena" — a mudança que
parece pequena é justamente a que ninguém analisa.

## 1. Find References

Use o Serena, não busca textual:

- `find_symbol` para localizar a definição
- `find_referencing_symbols` para achar **todos** os consumidores

Busca por texto (`grep`) encontra ocorrências do nome; busca semântica encontra **usos
reais**. A diferença aparece em nomes comuns (`send`, `status`, `id`).

## 2. Grafo de dependências

Use o RepoWise:

- `get_change_risk()` — pontuação de risco de defeito da alteração
- `get_risk()` — hotspots e dependentes
- `get_context()` — triage card do alvo

## 3. Testes afetados

Localize os testes que cobrem o alvo e todos os consumidores encontrados no passo 1.
Se **não houver** teste cobrindo o comportamento que você vai mudar, pare: o §45 exige
criar teste de caracterização do comportamento atual **antes** de substituí-lo.

## 4. Verificações do §27

Responda explicitamente, com evidência:

- quem depende dele
- quem chama suas funções
- quem implementa seus contratos
- quais testes dependem dele
- quais eventos produz
- quais eventos consome
- quais dados altera
- quais módulos podem ser afetados

## 5. Classificação de compatibilidade (§84)

```
Backward Compatible?  Data Compatible?  API Compatible?
Config Compatible?    Update Compatible?  User Compatible?
```

## 6. Gatilhos de parada (§98)

**Pare e peça decisão humana** se a análise revelar qualquer um destes:

- ambiguidade de regra de negócio
- risco de perda de dados
- breaking change
- decisão arquitetural irreversível
- migração destrutiva
- alteração de segurança crítica
- mudança de comportamento financeiro
- alteração de política de envio de mensagem
- alteração de armazenamento de credencial

Neste projeto o dado é financeiro e o canal é WhatsApp: um erro sai da tela e chega no
cliente. Não invente a regra ausente.

## Saída

Apresente antes de tocar em qualquer arquivo:

```
ALVO: <símbolo/módulo/canal>
REFERÊNCIAS: <n> em <arquivos>
RISCO (RepoWise): <score> — <hotspots>
TESTES AFETADOS: <lista>  |  COBERTURA AUSENTE: <lista>
COMPATIBILIDADE: <as 6 respostas do §84>
GATILHO DE PARADA: <nenhum | qual>
PLANO: <mudança mínima proposta>
```

Se houver gatilho de parada, entregue a análise e **pare aí**.
