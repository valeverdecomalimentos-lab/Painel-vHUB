# Medição sintética do gravador local

## Escopo

O ensaio exercita a fila `CicloConexaoSqlite` sobre um arquivo SQLite temporário em WAL.
São 24 lotes de 64 operações, cada uma com uma inserção em transação própria. Uma pausa
assíncrona após o commit verifica que duas operações aceitas não compartilham o gravador.
Após drenar e fechar, a base é reaberta em leitura e as 1.536 linhas são conferidas.

Não representa importação Consumer, latência WhatsApp, múltiplos processos ou comportamento
do disco do cliente. É a referência inicial; não existe medição anterior equivalente para
afirmar ganho percentual. Dados, identificadores e arquivo são sintéticos.

## Reproduzir

No PowerShell, na raiz do projeto:

```powershell
$env:VHUB_RELATORIO_CARGA = '1'
npx.cmd vitest run tests/infrastructure/carga-ciclo-sqlite.test.ts
Remove-Item Env:VHUB_RELATORIO_CARGA
```

O relatório opcional `reports/carga-sqlite.json` permanece fora do Git. Inclui ambiente,
instante, carga, espera/execução p50 e p95, variação de heap e contadores sem dados pessoais.
O teste exige integridade e concorrência unitária; tempos não são limites rígidos de aprovação
porque dependem do computador, armazenamento e atividades concorrentes. A variação de heap
é uma observação entre dois instantes, sem forçar coleta de lixo.

## Referência de 07/12/2026

Node 24.22.1, Windows, Intel Core i5-6500 3,20 GHz. Execução isolada às 12:31:52 UTC:

| Medida                     | Resultado        |
| -------------------------- | ---------------- |
| Operações concluídas       | 1.536 de 1.536   |
| Falhas / repetições        | 0 / 0            |
| Duração total              | 1.423 ms         |
| Espera p50 / p95           | 26,70 / 61,64 ms |
| Execução p50 / p95         | 0,63 / 1,90 ms   |
| Maior fila / concorrência  | 64 / 1           |
| Variação observada de heap | +1.663.400 bytes |

O ciclo tem admissão configurável, contando operação ativa e pendentes; saturação recusa nova
entrada sem executar seu callback. O padrão operacional de 256 não é uma promessa de vazão.
Encerramento interrompe admissão e aguarda trabalho aceito. Timeout não libera o gravador
enquanto o callback ainda estiver executando. Mudanças de limite exigem repetir falhas,
encerramento e carga. Medição ponta a ponta e limites de consultas externas continuam em F3.
