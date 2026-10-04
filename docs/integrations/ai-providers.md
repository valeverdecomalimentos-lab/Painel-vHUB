# Configuração local de provedores de IA

- **Status:** cofre e interface implementados; chamadas Gemini/OpenAI ainda desabilitadas
- **Decisões:** [ADR-0009](../decisions/0009-ai-provider-governance.md) e
  [ADR-0013](../decisions/0013-secrets-and-session-backup.md)

## Fluxo disponível

Em **Configurações**, a loja pode informar, substituir ou remover separadamente uma API key Gemini
e uma API key OpenAI/GPT. O renderer envia a nova chave uma vez ao processo principal. O cofre usa
`safeStorage` do Electron, grava somente o valor cifrado no perfil local e devolve à interface apenas
estado e data de atualização. A chave salva não é reexibida, exportada ou incluída em diagnóstico.

Se a proteção do sistema operacional estiver indisponível, a entrada fica bloqueada e nenhuma nova
credencial é persistida em texto claro. Escritas são serializadas e substituem o documento por
arquivo temporário, evitando perda entre atualizações concorrentes. Documento inválido não é
sobrescrito silenciosamente.

## Limite atual

Uma credencial marcada como configurada ainda não significa que ela foi aceita pelo provedor. Este
incremento não escolhe modelo, testa saldo/cota, envia prompt nem habilita resposta automática. O
próximo incremento precisa implementar a porta `ProvedorIa`, adapters reais, teste controlado de
conexão, timeout, limites, fallback e redaction antes de usar a chave no atendimento.

Gemini/OpenAI indisponível não bloqueia WhatsApp, Consumer, opt-out ou fluxos determinísticos.
