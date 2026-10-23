# ADR-0027 — IA tradutora de pedidos

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-13
- **Decisor:** proprietário; roteiro automático mantido, IA ajuda a preencher e organizar texto
- **Códice:** §18–§20, §30, §40, §57–§59, §65–§73, §98

## Decisão

Manter o autoatendimento determinístico. A IA propõe escolhas com evidência, sem decidir etapas,
confirmar pedido, preço, disponibilidade, adequação alimentar ou pagamento. Refeições usam somente
os nomes/opções publicados e formatos QT/EX/RF escritos no roteiro. Dado ausente não é inventado.
Perguntar só campos faltantes; manter uma confirmação final de refeição e aprovação humana da loja.

No hortifruti, tradução opcional significa organizar o texto literal em linhas, não criar produtos,
quantidades ou unidades. Preservar cláusulas já separadas por ponto e vírgula ou quebra de linha,
ordem de palavras/números, unidades, negações e pontuação, inclusive frações. Sem separação explícita,
não inventar associação produto/quantidade. Guardar original junto da apresentação organizada;
resumo usa a apresentação e a comanda inclui também o original quando diferente.
Comandos, mensagem numérica isolada, dúvida, restrição, imagem/áudio e conteúdo pessoal não são lista
de tradução. Falha/schema/teto/ambiguidade conserva o original e o roteiro curto, sem retry ou loop.

Usar provedores/cofre e limites existentes. Contexto mínimo, sem conversa integral, telefone,
endereço, identidade, dados financeiros ou banco Consumer. Produtos locais servem só à minimização
dos termos necessários; não autorizar a IA a consultar estoque ou reescrever o cadastro.
Configuração habilitada autoriza interpretação de pedido; ajuda conversacional do hortifruti
continua desligada. Este complemento substitui somente a proibição de organização do texto nos
ADRs 0025/0026. Formatos e detalhes permanecem conferidos pela loja.

## Alternativas

| Critério     | Roteiro rígido                 | IA atendente livre            | Roteiro com tradução validada             |
| ------------ | ------------------------------ | ----------------------------- | ----------------------------------------- |
| Custo        | local                          | chamadas por turno            | tetos existentes, resposta local primeiro |
| Risco        | abandono                       | fatos/quantidades inventados  | evidência e texto original                |
| Complexidade | correções do cliente           | ferramentas/memória gerais    | portas existentes e validação pura        |
| Performance  | muitas perguntas               | rede em toda etapa            | uma chamada limitada quando útil          |
| Segurança    | gates existentes               | contexto excessivo            | contexto mínimo e schema fechado          |
| Manutenção   | regras duplicadas pelo cliente | regras no prompt              | domínio decide etapas                     |
| Migração     | nenhuma                        | memória de conversa nova      | campos JSON opcionais                     |
| Evolução     | pouco flexível                 | autoridade comercial indevida | Gemini/local pela mesma porta             |

Rejeitar atendimento livre e preenchimento sem evidência. Tradução não comprova o pedido comercial
completo. Dono: [Pedidos assistidos](../domains/pedidos-assistidos.md).

Complemento de linguagem em 2026-10-15, autorizado pelo proprietário: mensagens ao cliente usam
linguagem natural e comandos destacados, sem backend, IA ou revisão humana. Pedido recebido não
significa preço/estoque/preparo aprovados nem pagamento recebido. A equipe confere e confirma;
não prometer prazo, produção ou entrega iniciados. Diagnósticos técnicos permanecem administrativos.
