import { avaliarValidadeBackupConsumer } from '@domains/consumer/validade-backup-consumer';
import type { ProjecaoConsumerSqlite } from './projecao-consumer-sqlite';
import type { VisaoConsumerProjetada } from './visao-consumer-projetada';
export async function lerFonteConsumerCampanhas(
  projecao: ProjecaoConsumerSqlite,
  visao: VisaoConsumerProjetada,
  loja: string,
) {
  const atual = await projecao.obterAtual(loja);
  const lista = await visao.listarClientes(loja);
  return {
    clientes: lista.registros,
    snapshotId: atual?.id ?? 0,
    checksum: atual?.checksum ?? '',
    backupEmMs: atual?.backupEmMs ?? null,
    vigente:
      atual?.id === lista.snapshot?.id &&
      avaliarValidadeBackupConsumer(atual?.backupEmMs ?? null, Date.now()) === 'vigente',
  };
}
