# ADR-0044 — Admissão limitada e bloqueio conservador da proatividade

- **Status:** Aceito
- **Data:** 2026-12-07
- **Decisores:** proprietário, pela autorização de fortalecer autonomamente o motor; implementação e revisão pelos agentes do projeto
- **Códice:** §17, §18, §30, §40, §43, §57, §65–§70, §72–§75

## Context

A fundação F2 substitui a fila implícita do atendimento por um coordenador com admissão limitada,
recuperação compartilhada e drenagem. O limite normal de 256 operações excede o limite atual de
100 mensagens na entrada WhatsApp, mas outros caminhos também usam a mesma conexão.
A revisão reproduziu um problema: fila SQLite cheia podia rejeitar o registro de opt-out;
o canal tratava a rejeição em log e a campanha poderia continuar sem conhecer a recusa.

O proprietário autorizou continuar `apiconsumer.md`, com melhorias necessárias, preservando
segurança e separação do motor. Isso permite reduzir a capacidade de envio diante de incerteza;
não autoriza novos envios nem presumir consentimento.

## Problem

Como limitar memória sem perder a proteção de recusas e intervenções quando o gravador satura?

## Options

A. Uma fila ilimitada para todas as operações, preservando a ordem atual.

B. Limite único, recusando inclusive proteção de consentimento quando cheio.

C. Limite normal, reserva finita de admissão protegida e bloqueio durável de proatividade
se não for possível aceitar ou persistir a proteção.

## Evaluation

| Critério               | A — ilimitada             | B — limite único                        | C — reserva e bloqueio                               |
| ---------------------- | ------------------------- | --------------------------------------- | ---------------------------------------------------- |
| Custo                  | baixo imediato            | baixo                                   | médio, falhas e recuperação adicionais               |
| Risco                  | memória cresce sem limite | recusa pode ser perdida                 | proatividade pode ficar suspensa até revisão         |
| Complexidade           | baixa                     | baixa                                   | moderada, duas classes de admissão                   |
| Performance            | backlog imprevisível      | backlog limitado                        | backlog limitado com 16 vagas protegidas             |
| Segurança              | exaustão possível         | consentimento desprotegido              | incerteza impede proatividade                        |
| Manutenibilidade       | diagnóstico difícil       | simples mas incorreta                   | regras explícitas e testadas                         |
| Migração               | nenhuma                   | mudança sob carga                       | aditiva, marcador apenas em falha excepcional        |
| Compatibilidade futura | exige novo limite depois  | novos consumidores competem com recusas | capacidade por finalidade, sem prioridade arbitrária |

## Decision

Adotar C. A reserva aumenta somente a admissão; trabalho aceito mantém FIFO e um gravador.
Recusa proativa e intervenção humana usam o caminho protegido. Operações comuns não consomem
as vagas reservadas. A reserva também é finita; não criar lista ilimitada de esperas.

Se a proteção não puder ser aceita ou persistida, bloquear proatividade para o banco operacional.
Em banco de arquivo, criar um marcador local estático, sem telefone, conteúdo ou credencial,
fora da transação ocupada. Sua existência mantém o bloqueio após reinício. O marcador não contém
código executável nem autorização e não é removido automaticamente. Todas as lojas nesse banco
ficam conservadoramente bloqueadas. Banco em memória possui somente a barreira em memória.

Consulta de bloqueios das campanhas deve verificar a barreira no caminho já usado antes do envio.
Erro ao gravar o marcador mantém bloqueio em memória e diagnóstico sanitizado; não prometer
durabilidade se o armazenamento falhou. Retomar exige recuperar e registrar as recusas/intervenções
pendentes, confirmar a integridade e só então uma decisão operacional explícita. Nenhuma recuperação
automática permite envio. Uma futura interface deve expor o bloqueio sem expor caminhos privados.

Falha do relógio de medição não pode alterar commit, deixar o ciclo ocupado ou repetir callback.
Encerramento drena trabalho aceito; timeout não libera o gravador de callback ainda ativo.

## Consequences

Memória e backlog normais ficam limitados sem sacrificar o caminho de consentimento sob carga
normal. Saturação extrema reduz disponibilidade de campanhas para preservar segurança.
O marcador acrescenta um artefato de recuperação local e exige diagnóstico e procedimento próprio.
Falha física de armazenamento continua sendo uma limitação: não existe persistência garantida
quando nenhum meio local aceita gravação.

## Rejected Alternatives

Fila ilimitada: transfere a falha para memória e torna imprevisível a drenagem.

Limite único: a reprodução confirmou perda da proteção de recusa sob saturação.

Repetir a proteção em outro canal ou presumir consentimento após erro: amplia efeitos sem evidência.

Liberar o gravador após `Promise.race`: o callback ainda pode escrever e compartilhar transação alheia.

## Migration Impact

Sem alteração destrutiva de schema, dados comerciais ou política de envio. O marcador nasce somente
em falha excepcional. Reabrir o aplicativo conserva o bloqueio. Versões antigas não conhecem esse
marcador: downgrade exige suspender campanhas e reconciliar proteção pendente antes de operar.
O coordenador abrange a conexão operacional do atendimento; bancos independentes permanecem fora.

## Future Revisit Conditions

Reavaliar a reserva se a carga medida atingir o limite normal ou protegido, ou se outro processo
passar a escrever nesse banco. Antes de habilitar recuperação pelo painel, testar persistência de
recusas, reinício, falha de disco, diagnóstico e desbloqueio deliberado sem envio automático.
