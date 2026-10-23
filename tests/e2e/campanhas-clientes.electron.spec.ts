import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { encerrarApp, launchApp } from './launch-app';
import { CONSULTAS_GRUPOS_CONSUMER } from '../../src/infrastructure/consumer/consultas-consumer';

test('perfil usa histórico completo e campanha prepara pela ponte sem enviar para a rede', async () => {
  const app = await launchApp();
  try {
    const janela = await app.firstWindow();
    await janela.getByRole('button', { name: 'Campanhas', exact: true }).click();
    await expect(janela.getByText('Nenhum snapshot importado', { exact: false })).toBeVisible();
    const diretorio = await app.evaluate(({ app }) => app.getPath('userData'));
    const contexto = JSON.parse(
      await readFile(join(diretorio, 'configuracao', 'contexto-operacional.v1.json'), 'utf8'),
    ) as { lojaAtivaId: string };
    const banco = new DatabaseSync(join(diretorio, 'projecao-consumer.sqlite'));
    try {
      const agora = Date.now();
      const contagens = Object.fromEntries(CONSULTAS_GRUPOS_CONSUMER.map((c) => [c.grupo, 0]));
      Object.assign(contagens, { contatos: 1, produtos: 1, pedidos: 12, itensPedido: 12 });
      banco
        .prepare(
          `INSERT INTO snapshots_consumer (id,loja_id,checksum,origem,extraido_em_ms,importado_em_ms,backup_em_ms,estado,schema_json,contagens_json) VALUES (1,?,?,?,?,?,?,'preparando','[]',?)`,
        )
        .run(
          contexto.lojaAtivaId,
          'a'.repeat(64),
          'fixture-e2e',
          agora,
          agora,
          agora,
          JSON.stringify(contagens),
        );
      const inserir = banco.prepare('INSERT INTO registros_consumer VALUES(?,?,?,?)');
      inserir.run(
        1,
        'contatos',
        '1',
        JSON.stringify({
          id: 1,
          nome: 'Cliente Sintético E2E',
          celular: '11999999901',
          criadoEm: '2020-01-01T10:00:00',
        }),
      );
      inserir.run(
        1,
        'produtos',
        '1',
        JSON.stringify({ id: 1, nome: 'Produto sintético', precoVenda: 10, estoqueAtual: 5 }),
      );
      for (let indice = 1; indice <= 12; indice += 1) {
        inserir.run(
          1,
          'pedidos',
          String(indice),
          JSON.stringify({
            id: indice,
            clienteId: 1,
            fechadoEm: new Date(agora - indice * 86400_000).toISOString(),
            valorTotal: 10,
          }),
        );
        inserir.run(
          1,
          'itensPedido',
          String(indice),
          JSON.stringify({
            id: indice,
            pedidoId: indice,
            produtoId: 1,
            quantidade: 1,
            valorTotal: 10,
          }),
        );
      }
      banco.prepare("UPDATE snapshots_consumer SET estado='fechado' WHERE id=1").run();
    } finally {
      banco.close();
    }
    await janela.getByRole('button', { name: 'Clientes', exact: true }).click();
    await janela.getByRole('button', { name: 'Ver perfil' }).click();
    await expect(janela.getByRole('region', { name: 'Hábitos de compra' })).toBeVisible();
    await expect(
      janela.getByText('12 compras com valor informado', { exact: false }),
    ).toBeVisible();
    await janela.keyboard.press('Escape');
    await janela.getByRole('button', { name: 'Campanhas', exact: true }).click();
    await janela.getByLabel('Nome da campanha').fill('Campanha sintética');
    await janela
      .getByLabel('Mensagem', { exact: true })
      .fill('Olá, {{primeiro_nome}}! Confira as novidades.');
    await janela.getByLabel('Seu celular para teste').fill('11999999903');
    await janela.getByRole('button', { name: 'Selecionar disponíveis (1)' }).click();
    await janela.getByRole('button', { name: 'Preparar prévia para 1 clientes' }).click();
    await expect(janela.getByRole('region', { name: 'Revisão da campanha' })).toContainText(
      'Olá, Cliente! Confira as novidades.',
    );
    await janela.getByRole('button', { name: 'Enviar somente o teste' }).click();
    await expect(janela.getByRole('alert')).toContainText('Conecte o WhatsApp');
    await expect(janela.getByRole('button', { name: 'Iniciar envio para 1 clientes' })).toHaveCount(
      0,
    );
    const campanhas = new DatabaseSync(join(diretorio, 'campanhas.sqlite'));
    try {
      const registro = campanhas.prepare('SELECT dados_json FROM campanhas').get() as {
        dados_json: string;
      };
      expect(JSON.parse(registro.dados_json)).toMatchObject({
        testeEstado: 'pendente',
        itens: [{ estado: 'pendente' }],
      });
    } finally {
      campanhas.close();
    }
  } finally {
    await encerrarApp(app);
  }
});
