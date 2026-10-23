import type { CredencialFirebird } from '@contracts/configuracao-consumer';
import type { SnapshotConsumerImportado } from '@contracts/operacoes-integracoes';
import { ExtratorConsumerIsolado } from '@infrastructure/consumer';
import { horarioDoNome } from '@infrastructure/consumer/google-drive-publico';
import type { ProjecaoConsumerSqlite } from '@infrastructure/consumer/projecao-consumer-sqlite';
import type { RestauradorConsumerIsolado } from '@infrastructure/consumer/restaurador-consumer-isolado';
import type { SnapshotDriveLocal } from '@infrastructure/consumer/snapshot-drive-local';

type Entrada = Readonly<{
  credenciais: readonly CredencialFirebird[];
  lojaId: string;
  novoCancelamento: () => AbortSignal;
  projecao: ProjecaoConsumerSqlite;
  restaurador: RestauradorConsumerIsolado;
  snapshots: SnapshotDriveLocal;
  validarAtualidade?: () => Promise<void>;
}>;

export async function importarSnapshotConsumer({
  credenciais,
  lojaId,
  novoCancelamento,
  projecao,
  restaurador,
  snapshots,
  validarAtualidade,
}: Entrada): Promise<SnapshotConsumerImportado> {
  if (credenciais.length === 0)
    throw new Error('Configure a credencial Firebird protegida antes de importar o Consumer.');
  const backup = await snapshots.obterMaisRecente(lojaId);
  const sinal = novoCancelamento();
  await validarAtualidade?.();
  const extracao = await restaurador.comBancoRestaurado(
    backup,
    sinal,
    (banco) =>
      new ExtratorConsumerIsolado().extrair({
        ...(banco.credencial === undefined
          ? {}
          : {
              ambiente: {
                ...process.env,
                ISC_PASSWORD: banco.credencial.senha,
                ISC_USER: banco.credencial.usuario,
              },
            }),
        destino: banco.destino,
        isql: banco.ferramentas.isql,
        sinal,
      }),
    credenciais,
  );
  await validarAtualidade?.();
  const resultado = await projecao.importar({
    backupEmMs: backup.backupEm
      ? Date.parse(backup.backupEm)
      : (horarioDoNome(backup.nomeArquivo)?.instante ?? null),
    checksum: backup.sha256,
    extracao,
    extraidoEmMs: Date.now(),
    lojaId,
    origem: 'snapshot-drive-local',
  });
  return {
    contatosComplementados: resultado.contatosComplementados ?? 0,
    checksum: resultado.snapshot.checksum,
    idempotente: resultado.idempotente,
    importadoEm: new Date(resultado.snapshot.importadoEmMs).toISOString(),
    snapshotId: resultado.snapshot.id,
  };
}
