# ADR-0040 — Perfis comportamentais e campanhas manuais

- **Status:** aceito pelo proprietário nesta sessão
- **Data:** 2026-10-23
- **Donos:** Clientes/retenção e Campanhas operacionais
- **Complementa:** ADRs 0008, 0011 e 0031

## Decisão

O proprietário solicitou perfis semelhantes ao legado, com produtos, frequência, horários e ticket
médio, além de campanhas utilizáveis no fim de semana. O histórico e os cálculos ficam locais;
campanhas promocionais seguem revisão individual, teste e confirmação humana. Não exigem IA.

| Alternativa                                   | Consequência                             | Decisão                |
| --------------------------------------------- | ---------------------------------------- | ---------------------- |
| Usar somente dez compras                      | Amostra truncada distorce o hábito       | Rejeitada para análise |
| Analisar o histórico disponível no snapshot   | Evidência reproduzível e sem custo de IA | Adotada                |
| Reproduzir disparo sem revisão                | Perde controle da seleção e da recusa    | Rejeitada              |
| Seleção, teste, confirmação e fila persistida | Mantém operação e conferência humana     | Adotada                |

## Perfil e lembretes

A projeção conserva dez compras na consulta curta e calcula o comportamento sobre todos os pedidos
fechados associados ao cadastro naquele snapshot. Exclui pedidos/itens removidos e datas inválidas
ou futuras. Valores ausentes não entram no denominador do ticket; somas usam centavos. Produtos
repetidos em linhas do mesmo ticket contam como uma ocorrência de compra.

O perfil mostra primeira/última compra, quantidade, total conhecido, ticket médio, ausência, média e
mediana dos intervalos, dias, faixas de seis horas no fuso São Paulo, produtos e categorias. Três
compras sustentam a avaliação inicial; duas ocorrências sustentam recorrência. Ausência maior que
1,5 vez a mediana positiva produz sinal de acompanhamento, sem autorizar envio.

O caderno oferece texto para revisão/cópia quando há recorrência, catálogo ativo, preço/estoque
informados e fonte vigente. Não agenda retenção autônoma e não transfere histórico, telefone,
endereço ou saldo ao provedor de IA. Os gates da retenção autônoma continuam no ADR-0008.

## Campanha promocional

Implementa a revisão explícita de 2026-10-05 do ADR-0008: contatos importados começam disponíveis
para divulgação; recusas persistidas prevalecem. As cláusulas anteriores de preferência inicial
desconhecida não substituem essa revisão. Cobrança coletiva permanece fora deste fluxo.

O operador escreve texto, pode anexar imagem local, escolhe clientes, intervalo de 0,1–120s e seu
celular de teste. Campos permitidos: `{{nome}}`, `{{primeiro_nome}}`, `{{loja}}`; inclui saída
determinística. A prévia é imutável. Qualquer edição prepara outra prévia com novo teste. O teste
vale uma hora, é consumido no início e limita também a duração da execução. O operador precisa
conferir o teste recebido e confirmar o lote. Operador local, momento, hashes, seleção e resultados
ficam persistidos. Nenhum envio é iniciado só por abrir uma tela ou reiniciar o programa.

A fila reserva uma intenção antes da rede, revalida fonte, cadastro/telefone, sessão, prazo,
supressões e entradas ainda não processadas antes do SDK. Usa cadastro ativo recente único conforme
ADR-0031; empate não resolve por nome. PN e LID usam o vínculo verificado. LID com recusa ou entrada
pendente sem vínculo bloqueia conservadoramente a campanha até identificação. O teste também
respeita bloqueios por telefone, inclusive fora do catálogo Consumer.

Recusa textual é gravada prioritariamente na recepção, inclusive com fila de atendimento cheia;
mensagem comum posterior não remove a recusa. O alias mínimo de uma preferência persistida não é
apagado pela retenção de identidades. Atendimento solicitado continua permitido.

Pausa/cancelamento impedem novas chamadas; um envio já iniciado pode terminar. Aceite é gravado fora
do tratamento da falha de rede. Falha de persistência interrompe o executor; reserva interrompida
vira indeterminada ao reabrir. Indeterminados nunca voltam à seleção pendente automaticamente.
Reinício pausa a execução e exige ação explícita para retomar somente pendentes, dentro da validade
do teste e da mesma origem. Fonte alterada ou prazo vencido exigem nova prévia/teste. Resultado
aceito pelo adapter não é recibo de entrega/leitura. O relatório discrimina resultados por cliente.

## Persistência e limites

O validador Zod já instalado é incluído no bundle do preload. Preload sandboxado não carrega
dependência npm externa por `require`; mantém `sandbox`, `contextIsolation` e Node desabilitado no
renderer. O E2E atravessa a ponte para detectar regressão que um teste isolado de schema não vê.

`campanhas.sqlite` é separado de atendimento e retenção autônoma. Revisão otimista impede comandos
antigos; a consulta operacional sem limite não depende das trinta campanhas exibidas na tela.
Recuperação e auditoria são locais. Aplica prazos já aceitos no ADR-0011: conteúdo/seleção por 180
dias e auditoria mínima sem texto, nome ou telefone de destinatário por 365 dias. Supressões e o
vínculo necessário para respeitá-las permanecem separados. Não há migração destrutiva do Consumer.

Não adiciona canal, dependência, credencial, disparo de cobrança nem retenção agendada. Comparação
do legado foi somente leitura. Envio real e campanha comercial dependem do teste e da confirmação
concretos no aplicativo; testes automatizados usam dados sintéticos e transporte simulado.

## Validação

Regressões cobrem histórico acima de dez compras, cancelamentos, amostra, valores ausentes, rotina,
preferências PN/LID, saturação, alteração durante resolução, teste único/expirado, revisão, pausa,
cancelamento, fonte/sessão alteradas, recuperação, aceite antes da falha de disco, retenção e fila
antiga além do limite visual. E2E isolado verifica perfil e preparação reais por IPC sem envio.
