# Identidade da loja

## Regra implementada

Uma loja ativa por instalação; contexto resolvido no main, nunca por ID enviado pelo renderer.
Perfil inclui nome, documento, telefone, WhatsApp, e-mail, endereço, horário, rodapé impresso,
paleta pré-validada, papel 80 mm/A4, impressora opcional e referência local da logo. Campos opcionais vazios não são inventados.

Dados persistem no SQLite de atendimento, isolados por loja. Nome salvo no perfil atualiza somente
o nome de um menu que já exista; não habilita o bot. Salvar nome no menu preserva os demais campos do
perfil. As duas atualizações e a auditoria são transacionais. Leitura falha bloqueia edição, evitando
sobrescrever identidade com defaults. Logo ausente permite editar/remover a referência.

Aparência e formulário compartilham rascunho enquanto se alternam as abas. Botão de salvar aplica
nome/paleta/logo ao shell; o perfil é recuperado ao reabrir. Créditos e ícone oficiais vHUB permanecem.
Auditoria registra campos alterados, sem valores, pela retenção de 365 dias do atendimento.

Importação de logo usa picker nativo; mídia PNG/JPEG/WebP até 4 MB é copiada para nome UUID no diretório
da loja derivado por hash. Caminhos não atravessam IPC e arquivos de outra loja são recusados.
Remover a referência não exclui o arquivo físico. Limpeza/retenção de mídias e validação raster completa
permanecem dívidas registradas no [ADR-0018](../decisions/0018-identidade-loja-e-cardapio-estruturado.md).

## Operação e limites

### Hierarquia visual operacional

Clientes usam cartões separados, fundos alternados e nomes sem truncamento. **Perfil aberto**,
borda azul e botão pressionado identificam a seleção carregada; respostas atrasadas de outra
seleção não substituem o perfil. Contato/saldo, compras e conta-corrente possuem blocos próprios.
O saldo conserva seu sinal e significado, sem classificação financeira inferida pela cor.

Pedidos usam cabeçalho, borda lateral e situação escrita: azul em montagem, amarelo aguardando
revisão, verde aprovado, cinza concluído e vermelho cancelado. Conclusão prevalece visualmente
sobre aprovação. Observações recebem destaque próprio; os dados e a revisão não mudam.
Produtos possuem cabeçalho e linhas alternadas. Tokens semânticos claros/escuros independem da
paleta de marca e mantêm foco de teclado visível. Este layout é do painel, não da comanda de 80 mm.

### Configurações e impressão

Abra **Configurações → Perfil da loja** para logo, contatos, rodapé e papel. **Aparência** oferece
prévia do nome/paleta. Use **Salvar perfil e aparência** para aplicar ambos.
**Inteligência artificial** mantém o cofre existente; **Consumer e backup** reúne origem e monitor.
Nenhuma dessas alterações envia WhatsApp, confirma compra ou implica que a IA esteja conectada.

Em **Cardápio**, a prévia combina identidade salva com rascunho do dia. **Imprimir cardápio salvo**
usa a publicação vigente salva, não alterações pendentes. Sem impressora salva, o diálogo permite escolher a impressora;
cancelamento/falha não reenvia e resultado indeterminado exige conferir a fila antes de tentar outra vez.
Saída aceita pela fila não garante impressão física. Equipamento/driver precisam de ensaio manual.
Este fluxo imprime cardápio, não pedido/comanda de produção.

## Impressora salva, troca e modo diálogo

O [ADR-0029](../decisions/0029-impressora-salva-por-loja.md) permite escolher a fila local em
**Configurações → Perfil da loja → Impressora da loja**. **Buscar / atualizar impressoras** lista
nomes instalados no Windows; escolher e **Salvar perfil e aparência** aplica à loja ativa.
Papel 80 mm/A4 permanece separado. Campo novo `impressoraNome` guarda nome interno exato, não nome
amigável. Perfil antigo sem o campo lê como nulo/modo diálogo, sem regravar só por leitura.
Mesma persistência/auditoria do perfil, sem dado bruto de driver ou valor em log/auditoria.

Impressora salva elimina seleção repetida do Windows após clicar em imprimir comanda/cardápio;
salvar a configuração não imprime. O [ADR-0042](../decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md)
acrescenta uma opção explícita de impressão automática de novos pedidos completos e sem pendência.
Ela exige impressora salva; configuração ausente conserva o caminho manual. Pedidos com dúvidas,
observações ou solicitações livres seguem para conferência humana. Condições e recuperação pertencem
a [Pedidos assistidos](pedidos-assistidos.md#impressão-automática-por-loja).
Para trocar, atualizar lista, escolher outra e salvar. Para remover,
escolher **Escolher no diálogo do Windows a cada impressão** e salvar. Não muda padrão global.

Nome novo é conferido no main ao salvar. Seleção antiga removida do Windows permanece visível/salva
como não encontrada; pode editar outros campos do perfil ou limpar/trocar explicitamente.
Antes de imprimir, conferir lista atual após carregar documento, depois loja/aplicativo/perfil e
publicação vigente ou pedido aprovado/revisão/conclusão. Mudança exige atualizar e pedir nova
impressão, sem escolher outro destino no mesmo clique. Enumeração tem limite de cinco segundos.
Trava única entre documentos, uma cópia, timeout e limpeza permanecem. Manual e automático
compartilham a reserva de pedido; remover a impressora exige desativar a política automática.

Falha/ausência não usa impressora padrão e não tenta novamente. Mensagem indica onde trocar a
impressora; resultado duvidoso exige conferir fila e papel. Driver pode aceitar trabalho mesmo
offline: não prometemos detectar energia/conexão nem entrega física. Impressora virtual/PDF pode
abrir diálogo próprio ou falhar. Não contornar. Nenhuma validação automática substitui ensaio físico.

```mermaid
flowchart LR
  Clique[Imprimir manualmente] --> Carregar[Carregar documento]
  Carregar --> Selecionada{Impressora salva?}
  Selecionada -->|Não| Gate[Reconferir dados e configuração]
  Selecionada -->|Sim| Existe{Nome interno ainda disponível?}
  Existe -->|Não ou erro| Aviso[Avisar e permitir trocar em Configurações]
  Existe -->|Sim| Gate
  Gate --> Modo{Destino salvo?}
  Modo -->|Sim| Fila[Enviar uma cópia à fila escolhida]
  Modo -->|Não| Dialogo[Diálogo do Windows]
  Dialogo --> Fila
  Fila --> Conferir[Conferir papel; sem retry automático]
```
