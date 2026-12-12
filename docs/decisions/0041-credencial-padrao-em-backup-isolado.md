# ADR-0041 — Credencial padrão na restauração isolada do Consumer

- **Status:** aceito
- **Data:** 2026-12-04
- **Decisor:** proprietário, nesta sessão
- **Complementa:** ADR-0034

## Contexto

O link público do Drive permite baixar o backup, mas a restauração Firebird exige autenticação.
O operador pediu que instalações com a credencial padrão funcionem apenas com o link e que a
interface solicite credencial personalizada somente quando a tentativa padrão falhar.

## Decisão

Na ausência de credencial personalizada no cofre da loja, o vHUB tenta a credencial padrão pública
`SYSDBA/masterkey` exclusivamente na restauração de uma cópia temporária do backup. A tentativa
usa variáveis de ambiente do processo Firebird temporário; não acessa o banco de produção, não
grava a senha padrão no cofre, no backup ou em logs e não a devolve à interface. Uma credencial
personalizada salva no cofre protegido tem prioridade e não aciona a tentativa padrão.

Se a restauração padrão falhar, a pasta continua salva e o painel pede a credencial personalizada.
Após salvá-la, a importação é repetida. Falhas de download, ferramenta ou arquivo também preservam
a última projeção fechada; a mensagem não presume que toda falha seja de senha.

## Consequências

A credencial padrão é conhecida publicamente e aparece no código distribuído. Esta decisão não
autoriza usá-la contra o Firebird de produção nem altera a autorização de saldo e compras da loja.
Lojas com senha personalizada continuam protegidas pelo cofre do Windows. A ausência de senha
personalizada deixa de impedir a atualização automática ao iniciar.

Se a autorização financeira já estiver ativa, uma importação válida poderá disponibilizar as
consultas de saldo e compras. A decisão sobre desativar essa autorização no perfil instalado
permanece separada; o ensaio real desta mudança usou um perfil temporário com financeiro desligado.
