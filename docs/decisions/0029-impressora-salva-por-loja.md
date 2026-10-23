# ADR-0029 — Impressora salva por loja

- **Status:** Aceito para implementação incremental
- **Data:** 2026-10-15
- **Decisor:** proprietário; salvar impressora e poder trocá-la sem selecioná-la a cada impressão
- **Códice:** §30, §40, §43, §57–§59, §65–§73

## Decisão

Guardar nome interno exato da impressora no perfil local da loja, com seleção/troca explícitas
em Configurações → Perfil da loja. Campo aditivo nulo mantém diálogo do Windows e compatibilidade
com perfil antigo, sem regravar na leitura. Não alterar a impressora padrão do sistema.

Impressão continua manual, uma cópia, com aprovação/conferência do pedido, mesma comanda da prévia,
papel configurado e trava comum entre documentos. Nome salvo permite `silent: true` com `deviceName`
exato; não transforma chegada de pedido em impressão automática. Complementa somente a exigência
do diálogo dos ADRs 0018/0021, não aprovação/revisão ou segurança do documento.

Listar impressoras no main pela janela principal, IPC sem payload, somente nome/nome exibido.
Validar nome novo ao salvar e lista atual antes de imprimir. Nome ausente/erro não substitui pela
padrão e não reenvia; avisar como trocar/limpar seleção. Perfil indisponível na lista continua salvo
e visível, sem apagar silenciosamente. Catálogo limitado e timeout; sem dados brutos de driver/log.

Aceitação pela fila não comprova impressão física, conexão, papel ou corte. Driver pode aceitar
trabalho offline; conferir fila antes de repetir. Impressoras virtuais/PDF podem exigir diálogo
próprio ou falhar; não contornar. Sem spooler próprio, descoberta em rede ou instalação de driver.

## Alternativas

| Critério     | Diálogo sempre       | Padrão global do Windows    | Impressora explícita por loja      |
| ------------ | -------------------- | --------------------------- | ---------------------------------- |
| Custo        | seleção repetida     | local                       | local                              |
| Risco        | erro de seleção      | documento em destino errado | nome exato e recusa conservadora   |
| Complexidade | existente            | baixa                       | campo aditivo e catálogo restrito  |
| Performance  | interação toda vez   | direta                      | direta após clique manual          |
| Segurança    | diálogo              | afeta outros programas      | sem trocar padrão global           |
| Manutenção   | incômodo operacional | dependência oculta          | configuração visível e removível   |
| Migração     | nenhuma              | muda ambiente               | perfil antigo continua com diálogo |
| Evolução     | limitada             | destino único implícito     | por loja, mesma rota de impressão  |

Rejeitar fallback automático e impressão na chegada do pedido. Dono:
[Identidade da loja](../domains/identidade-loja.md).
Fonte: [impressão e lista de impressoras do Electron](https://www.electronjs.org/docs/latest/api/web-contents#contentsprintoptions-callback).
