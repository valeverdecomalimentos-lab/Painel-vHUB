# Update e Distribuição — Painel vHUB

- **Status:** Aceito para implementação incremental
- **Data:** 2026-09-28
- **Pré-condição de produção:** certificado de assinatura e endpoint HTTPS controlado pela vHUB
- **Regra:** nenhum artefato não assinado é oferecido como update estável

## Objetivo

Distribuir o vHUB comercialmente com artefatos verificáveis, atualização segura, rollback e
compatibilidade de dados, sem confundir update com licença nem transformar falha de rede em perda de operação.

## Artefatos por release

Cada release deve produzir, de forma reprodutível:

- instaladores por plataforma suportada;
- manifesto com versão, canal, commit, schema mínimo/máximo e data;
- hashes e assinatura do artefato;
- SBOM e inventário de dependências;
- notas de release e instruções de rollback;
- política de licença compatível, sem embutir segredo do cliente.

## Canais

| Canal   | Objetivo                      | Regra de promoção                             |
| ------- | ----------------------------- | --------------------------------------------- |
| interno | validação técnica e segurança | artefato reproduzível e smoke tests           |
| piloto  | lojas autorizadas e feedback  | janela observada e rollback pronto            |
| estável | clientes comerciais           | critérios de qualidade e incidentes avaliados |

O canal não deve alterar dados ou habilitar campanha por si só. Uma instalação pode permanecer em
versão estável quando um update não é compatível ou não há conectividade.

## Distribuição aceita

O MVP consulta um manifesto assinado em endpoint HTTPS controlado pela vHUB, independente do
provedor de armazenamento. O aplicativo pode baixar o instalador NSIS assinado, verificar hash,
assinatura e compatibilidade e pedir confirmação do operador. Instalação silenciosa automática não
faz parte do primeiro corte.

Se o endpoint estiver indisponível, a aplicação continua funcionando e permite importar manualmente
um pacote assinado. URL, chave pública e canal são configuração de distribuição da vHUB, não da loja.

## Fluxo de atualização

```text
consultar manifesto -> verificar assinatura/hash -> verificar compatibilidade
       -> backup validado -> instalar lado a lado -> migrar de forma controlada
       -> smoke check -> ativar ou rollback
```

- Consulta e download são separados da instalação.
- Assinatura é verificada antes de executar qualquer artefato.
- Backup e migração têm manifesto próprio e resultado auditado.
- Falha no smoke check retorna à versão anterior sem apagar o estado.
- Atualização interrompida pode ser retomada sem duplicar migration ou job.

## Compatibilidade de dados

- Cada versão declara schema mínimo e máximo suportados.
- Migration é monotônica, versionada, idempotente e reversível por restauração validada.
- Downgrade de binário não implica downgrade destrutivo de dados.
- Incompatibilidade entra em modo de manutenção explícito, com instrução de suporte.

## Licença e operação offline

Licenciamento segue o ADR-0010 e deve ser um estado separado do mecanismo de update. Expiração,
falha de rede ou indisponibilidade do servidor não apaga dados, consentimentos ou backups. A
tolerância offline, grace period e limites de dispositivo só serão implementados após decisão aceita.

## Rollback e recuperação

- preservar versão anterior até smoke check concluído;
- manter backup identificado por instalação e schema;
- revogar artefato comprometido sem destruir dados locais;
- permitir suporte exportar diagnóstico sanitizado da tentativa;
- registrar motivo, versão, ator e resultado do rollback.

## Segurança de distribuição

- chave de assinatura fica fora do repositório e com rotação planejada;
- pipeline bloqueia segredo, dependência não fixada e artefato sem SBOM;
- instalador aplica permissões mínimas e configurações seguras do Electron;
- origem do update é allowlist e o manifesto é validado antes de qualquer download confiável;
- hotfix emergencial exige revisão, changelog e trilha de aprovação.

## Verificação antes de produção

- build reproduzível e hash conferido;
- assinatura válida e falha de assinatura testada;
- instalação limpa, upgrade, interrupção e rollback;
- migração com backup válido e backup corrompido;
- offline durante consulta, download, instalação e ativação;
- compatibilidade com configurações e marca da loja;
- ausência de segredo em instalador, logs e notas de release.

## Decisões aplicadas

- D-06 separa licença vitalícia do mecanismo de update.
- D-07 e D-10 definem backup, retenção e tratamento de segredos.
- Distribuição usa manifesto HTTPS e instalador NSIS assinados, com confirmação do operador.

## Próximo uso

Criar pipeline de release, política de assinatura, matriz de compatibilidade e runbook de rollback.
Publicação estável continua bloqueada até certificado e endpoint existirem.
