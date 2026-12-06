import { expect, test, type ElectronApplication } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { encerrarApp, launchApp } from './launch-app';
let app: ElectronApplication;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  app = await launchApp();
});
test.afterAll(async () => {
  await encerrarApp(app);
});
test('catálogo Gemini sem chave apresenta orientação, sem liberar teste ou rede de geração', async () => {
  const janela = await app.firstWindow();
  await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
  await janela.getByRole('button', { name: 'Inteligência artificial', exact: true }).click();
  await expect(janela.getByLabel('Modelo Gemini')).toBeEnabled();
  await expect(
    janela.getByRole('button', { name: 'Testar IA com pedido sintético' }),
  ).toBeDisabled();
  await janela.getByRole('button', { name: 'Atualizar modelos Gemini' }).click();
  await expect(
    janela.getByText('Cadastre a chave do provedor no cofre acima e tente novamente.'),
  ).toBeVisible();
});
test('configura IA desabilitada pela ponte real e recupera modelo/contexto após reload', async () => {
  const janela = await app.firstWindow();
  await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
  await janela.getByRole('button', { name: 'Inteligência artificial', exact: true }).click();
  await expect(janela.getByLabel('Modelo Gemini')).toBeEnabled();
  await janela.getByRole('button', { name: 'Informar identificador manualmente' }).click();
  await janela.getByLabel('Modelo da sua conta').fill('gemini-sintetico');
  await janela
    .getByLabel('Orientação da IA para o atendimento')
    .fill('QT significa quentinha. Confirmar humanamente.');
  await janela.getByLabel('Chamadas máximas por dia nesta instalação').fill('20');
  await janela.getByRole('button', { name: 'Salvar configuração do atendimento IA' }).click();
  await expect(
    janela.getByText('Configuração IA salva. Teste o provedor antes do piloto.'),
  ).toBeVisible();
  await janela.reload();
  await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
  await janela.getByRole('button', { name: 'Inteligência artificial', exact: true }).click();
  await expect(janela.getByLabel('Modelo Gemini')).toHaveValue('gemini-sintetico');
  await expect(janela.getByLabel('Orientação da IA para o atendimento')).toHaveValue(
    'QT significa quentinha. Confirmar humanamente.',
  );
  await expect(janela.getByLabel('Usar IA nos pedidos')).not.toBeChecked();
});
test('mostra resumo limpo, exige conferência e aprova com revisão durável sem imprimir', async () => {
  const perfil = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(perfil).toContain('vhub-e2e-');
  const banco = new DatabaseSync(join(perfil, 'atendimento.sqlite'));
  const loja = (
    banco.prepare('SELECT loja_id FROM configuracoes_ia_pedido LIMIT 1').get() as {
      loja_id: string;
    }
  ).loja_id;
  const data = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const prato = {
    id: 'b',
    nome: 'Bisteca',
    publicado: true,
    acompanhamentos: ['Arroz', 'Feijão'],
    incluiGuarnicao: true,
    opcoesGuarnicao: ['Aipim frito'],
    opcoesSalada: ['Verde'],
  };
  const config = {
    menu: { nomeLoja: 'Loja Sintética' },
    publicacaoCardapio: { data, opcoesPedidos: '', pratos: [prato] },
  };
  banco
    .prepare('INSERT INTO configuracoes_atendimento VALUES (?,?)')
    .run(loja, JSON.stringify(config));
  const pedido = {
    id: 'pedido-e2e',
    revisao: 0,
    dataCardapio: data,
    etapa: 'confirmacao',
    estado: 'aguardando_revisao',
    modalidade: 'retirada',
    endereco: '',
    formaPagamento: 'dinheiro',
    observacoes: '',
    atualizadoEmMs: Date.now(),
    itens: [
      {
        prato,
        quantidade: 2,
        formato: 'QT',
        guarnicao: 'Aipim frito',
        salada: 'Verde',
        observacoes: 'feijão separado',
      },
    ],
  };
  banco
    .prepare('INSERT INTO pedidos_atendimento VALUES (?,?,?,?,?,?,?)')
    .run(
      loja,
      pedido.id,
      '987654321@lid',
      0,
      pedido.estado,
      pedido.atualizadoEmMs,
      JSON.stringify(pedido),
    );
  banco
    .prepare('INSERT INTO telefones_contatos_atendimento VALUES (?,?,?,?)')
    .run(loja, '987654321@lid', '5511999999999', Date.now());
  banco.close();
  const janela = await app.firstWindow();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await expect(janela.getByRole('heading', { name: 'Cliente: 5511999999999' })).toHaveCount(0);
  await janela.getByRole('button', { name: 'Conferência', exact: true }).click();
  await expect(janela.getByRole('heading', { name: 'Cliente: 5511999999999' })).toBeVisible();
  await expect(janela.getByText('Conferência obrigatória', { exact: true })).toBeVisible();
  await expect(janela.getByText('987654321@lid', { exact: true })).toHaveCount(0);
  const aprovar = janela.getByRole('button', { name: 'Aprovar pedido para cozinha' });
  await expect(aprovar).toBeEnabled();
  await expect(janela.locator('.resumo-cozinha')).toContainText('feijão separado');
  await aprovar.click();
  await expect(janela.getByText('Nenhum pedido aguardando conferência nesta loja.')).toBeVisible();
  await janela.getByRole('button', { name: 'Cozinha', exact: true }).click();
  await expect(janela.getByText('Aprovado pela loja', { exact: true })).toBeVisible();
  await expect(janela.getByRole('button', { name: 'Imprimir comanda' })).toBeEnabled();
  await janela.getByText('Mais ações', { exact: true }).click();
  await janela.getByRole('button', { name: 'Visualizar comanda antes de imprimir' }).click();
  const comanda = janela.frameLocator('iframe[title="Comanda para cozinha"]');
  await expect(comanda.getByText('COMANDA · COZINHA')).toBeVisible();
  await expect(
    comanda.locator('.atencao').filter({ hasText: 'ATENÇÃO · ESTE PRATO' }),
  ).toContainText('feijão separado');
  await expect(comanda.locator('body')).toContainText('5511999999999');
  await expect(comanda.locator('body')).toContainText('Dinheiro · recebimento não confirmado');
  await expect(comanda.locator('body')).not.toContainText('987654321@lid');
  await expect(comanda.locator('body')).not.toContainText('pedido-e2e');
  await expect(comanda.locator('section strong').filter({ hasText: /^Salada$/ })).toHaveCSS(
    'font-weight',
    '700',
  );
  await janela.screenshot({ path: 'test-results/comanda-cozinha-sintetica.png' });
  await janela.reload();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await expect(janela.getByText('Aprovado pela loja', { exact: true })).toBeVisible();
  const leitura = new DatabaseSync(join(perfil, 'atendimento.sqlite'), { readOnly: true });
  try {
    expect(leitura.prepare('SELECT estado,revisao FROM pedidos_atendimento').get()).toEqual({
      estado: 'aprovado',
      revisao: 1,
    });
    expect(leitura.prepare('SELECT acao FROM auditoria_revisoes_pedido').get()).toEqual({
      acao: 'aprovar',
    });
    expect(leitura.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
  } finally {
    leitura.close();
  }
});
test('edição humana, histórico e conclusão persistem pela ponte sandboxada sem envio', async () => {
  const janela = await app.firstWindow();
  await janela.getByText('Mais ações', { exact: true }).click();
  await janela.getByRole('button', { name: 'Editar pedido', exact: true }).click();
  await janela.getByLabel('Quantidade da refeição 1').fill('3');
  await janela.getByLabel('Observações da refeição 1').fill('sem feijão');
  await janela
    .getByLabel('Forma de pagamento escolhida (não confirma recebimento)')
    .selectOption('debito');
  await janela.getByLabel('Motivo da alteração').fill('Cliente solicitou correção');
  await janela
    .getByLabel('Conferi estas alterações com o cliente e assumo o atendimento humano.')
    .check();
  await janela.getByRole('button', { name: 'Salvar alterações e revisar' }).click();
  await expect(janela.getByRole('dialog', { name: 'Editar pedido', exact: true })).toHaveCount(0);
  await janela.getByRole('button', { name: 'Conferência', exact: true }).click();
  await expect(janela.getByText('Conferência obrigatória', { exact: true })).toBeVisible();
  await janela.reload();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await janela.getByRole('button', { name: 'Conferência', exact: true }).click();
  await expect(janela.getByText('Conferência obrigatória', { exact: true })).toBeVisible();
  await expect(janela.locator('.resumo-cozinha')).toContainText('sem feijão');
  await expect(janela.locator('.resumo-cozinha')).toContainText('Débito · a conferir');
  await expect(janela.getByText('Linha do tempo do pedido', { exact: true })).toHaveCount(0);
  await janela.getByRole('button', { name: 'Aprovar pedido para cozinha' }).click();
  await expect(janela.getByText('Nenhum pedido aguardando conferência nesta loja.')).toBeVisible();
  await janela.getByRole('button', { name: 'Cozinha', exact: true }).click();
  await expect(janela.getByText('Aprovado pela loja', { exact: true })).toBeVisible();
  await janela.getByText('Mais ações', { exact: true }).click();
  await janela.getByRole('button', { name: 'Concluir pedido', exact: true }).click();
  await janela.getByRole('button', { name: 'Confirmar conclusão do pedido' }).click();
  await expect(janela.getByText('Nenhum pedido pronto para cozinha.')).toBeVisible();
  await janela.getByRole('button', { name: 'Histórico', exact: true }).click();
  await expect(janela.getByText('Concluído', { exact: true })).toBeVisible();
  await expect(janela.getByRole('button', { name: 'Editar pedido', exact: true })).toHaveCount(0);
  await janela.reload();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await expect(janela.getByText('Nenhum pedido pronto para cozinha.')).toBeVisible();
  await janela.getByRole('button', { name: 'Histórico', exact: true }).click();
  await expect(janela.getByRole('heading', { name: 'Cliente: 5511999999999' })).toBeVisible();
  const perfil = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(perfil).toContain('vhub-e2e-');
  const leitura = new DatabaseSync(join(perfil, 'atendimento.sqlite'), { readOnly: true });
  try {
    expect(
      leitura.prepare('SELECT estado,revisao,contato_id FROM pedidos_atendimento').get(),
    ).toEqual({ estado: 'aprovado', revisao: 4, contato_id: '987654321@lid' });
    expect(
      leitura.prepare('SELECT COUNT(*) AS total FROM conclusoes_pedidos_atendimento').get(),
    ).toEqual({ total: 1 });
    expect(
      leitura.prepare('SELECT acao FROM historico_pedidos_atendimento ORDER BY revisao').all(),
    ).toEqual(
      ['registro_anterior', 'aprovar', 'editar', 'aprovar', 'concluir'].map((acao) => ({ acao })),
    );
    expect(leitura.prepare('SELECT estado FROM conversas_atendimento').get()).toEqual({
      estado: 'humana',
    });
    expect(
      leitura.prepare('SELECT COUNT(*) AS total FROM auditoria_retomadas_atendimento').get(),
    ).toEqual({ total: 0 });
    expect(leitura.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
  } finally {
    leitura.close();
  }
});
test('seleção local e endpoint são persistidos sem iniciar servidor ou rede', async () => {
  const janela = await app.firstWindow();
  await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
  await janela.getByRole('button', { name: 'Inteligência artificial', exact: true }).click();
  await expect(janela.getByLabel('Modelo Gemini')).toBeEnabled();
  await janela.getByLabel('Provedor', { exact: true }).selectOption('local');
  await janela.getByLabel('Servidor de IA local', { exact: true }).fill('http://localhost:1234/v1');
  await janela.getByLabel('Modelo da sua conta').fill('modelo-sintetico:7b');
  await janela.getByRole('button', { name: 'Salvar configuração do atendimento IA' }).click();
  await expect(
    janela.getByText('Configuração IA salva. Teste o provedor antes do piloto.'),
  ).toBeVisible();
  await janela.reload();
  await janela.getByRole('button', { name: 'Configurações', exact: true }).click();
  await janela.getByRole('button', { name: 'Inteligência artificial', exact: true }).click();
  await expect(janela.getByLabel('Provedor', { exact: true })).toHaveValue('local');
  await expect(janela.getByLabel('Servidor de IA local', { exact: true })).toHaveValue(
    'http://127.0.0.1:1234/v1',
  );
  await expect(janela.getByLabel('Modelo da sua conta')).toHaveValue('modelo-sintetico:7b');
  await expect(janela.getByLabel('Usar IA nos pedidos')).not.toBeChecked();
});
test('hortifruti permite texto livre, edição/revisão e prévia literal sem campos de refeição', async () => {
  const perfil = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(perfil).toContain('vhub-e2e-');
  const banco = new DatabaseSync(join(perfil, 'atendimento.sqlite'));
  try {
    const { loja_id: loja } = banco
      .prepare('SELECT loja_id FROM configuracoes_ia_pedido LIMIT 1')
      .get() as { loja_id: string };
    const pedido = {
      id: 'hortifruti-e2e',
      revisao: 0,
      dataCardapio: '2026-10-12',
      setor: 'hortifruti',
      listaHortifruti: 'bananas maduras\nrepolho pequeno e laranjas',
      etapa: 'confirmacao',
      estado: 'aguardando_revisao',
      itens: [],
      modalidade: 'retirada',
      endereco: '',
      formaPagamento: 'pix',
      observacoes: 'Separar embalagens',
      atualizadoEmMs: Date.now(),
    };
    banco
      .prepare('INSERT INTO pedidos_atendimento VALUES (?,?,?,?,?,?,?)')
      .run(
        loja,
        pedido.id,
        '5511888888888',
        0,
        pedido.estado,
        pedido.atualizadoEmMs,
        JSON.stringify(pedido),
      );
  } finally {
    banco.close();
  }
  const janela = await app.firstWindow();
  await janela.reload();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await janela.getByRole('button', { name: 'Conferência', exact: true }).click();
  await janela.getByText('Mais ações', { exact: true }).click();
  await janela.getByRole('button', { name: 'Editar pedido', exact: true }).click();
  await expect(janela.getByLabel('Quantidade da refeição 1')).toHaveCount(0);
  await janela
    .getByLabel('Lista de produtos do hortifruti')
    .fill('bananas maduras\nrepolho pequeno, laranjas e salsa');
  await janela.getByLabel('Motivo da alteração').fill('Cliente corrigiu quantidade');
  await janela
    .getByLabel('Conferi estas alterações com o cliente e assumo o atendimento humano.')
    .check();
  await janela.getByRole('button', { name: 'Salvar alterações e revisar' }).click();
  await expect(janela.getByText('Conferência obrigatória', { exact: true })).toBeVisible();
  await janela.getByRole('button', { name: 'Aprovar pedido para cozinha' }).click();
  await expect(janela.getByText('Nenhum pedido aguardando conferência nesta loja.')).toBeVisible();
  await janela.getByRole('button', { name: 'Cozinha', exact: true }).click();
  await expect(janela.getByText('Aprovado pela loja', { exact: true })).toBeVisible();
  await janela.getByText('Mais ações', { exact: true }).click();
  await janela.getByRole('button', { name: 'Visualizar comanda antes de imprimir' }).click();
  const comanda = janela.frameLocator('iframe[title="Comanda para cozinha"]');
  await expect(comanda.getByText('PEDIDO · HORTIFRUTI')).toBeVisible();
  const produtos = comanda.locator('section p').filter({ hasText: 'bananas maduras' });
  await expect(produtos).toContainText('repolho pequeno, laranjas e salsa');
  await expect(produtos).toHaveCSS('white-space', 'pre-line');
  await expect(comanda.locator('body')).toContainText('conferir produtos e quantidades');
  await expect(comanda.locator('body')).not.toContainText('Guarnição');
  await expect(comanda.locator('body')).toContainText('PIX · recebimento não confirmado');
  await janela.screenshot({ path: 'test-results/pedido-hortifruti-sintetico.png' });
});

test('cancelamento pela interface preserva pausa e histórico após reload', async () => {
  const perfil = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(perfil).toContain('vhub-e2e-');
  const banco = new DatabaseSync(join(perfil, 'atendimento.sqlite'));
  const { loja_id: loja, pedido_json: json } = banco
    .prepare("SELECT loja_id,pedido_json FROM pedidos_atendimento WHERE id='hortifruti-e2e'")
    .get() as { loja_id: string; pedido_json: string };
  const pedido = {
    ...(JSON.parse(json) as Record<string, unknown>),
    id: 'cancelamento-e2e',
    revisao: 0,
    estado: 'aguardando_revisao',
    atualizadoEmMs: Date.now(),
  };
  const contato = '5511777777777';
  try {
    banco
      .prepare('INSERT INTO pedidos_atendimento VALUES (?,?,?,?,?,?,?)')
      .run(
        loja,
        pedido.id,
        contato,
        0,
        pedido.estado,
        pedido.atualizadoEmMs,
        JSON.stringify(pedido),
      );
    banco
      .prepare('INSERT INTO conversas_atendimento VALUES (?,?,?,?)')
      .run(loja, contato, 'aguardando_humano', Date.now() - 1000);
    banco
      .prepare('INSERT INTO preferencias_atendimento VALUES (?,?,?,?)')
      .run(loja, contato, 'divulgacao', Date.now());
  } finally {
    banco.close();
  }
  const janela = await app.firstWindow();
  await janela.reload();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await janela.getByRole('button', { name: 'Conferência', exact: true }).click();
  await janela
    .locator('.cartao-pedido[data-situacao="aguardando_revisao"]')
    .getByText('Mais ações', { exact: true })
    .click();
  await janela.getByRole('button', { name: 'Cancelar rascunho' }).click();
  await janela.getByRole('button', { name: 'Confirmar cancelamento do pedido' }).click();
  await expect(janela.getByRole('heading', { name: `Cliente: ${contato}` })).toHaveCount(0);
  await janela.reload();
  await janela.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await janela.getByRole('button', { name: 'Pedidos e cozinha', exact: true }).click();
  await janela.getByRole('button', { name: 'Histórico', exact: true }).click();
  await expect(janela.getByRole('heading', { name: `Cliente: ${contato}` })).toBeVisible();
  const leitura = new DatabaseSync(join(perfil, 'atendimento.sqlite'), { readOnly: true });
  try {
    expect(
      leitura
        .prepare('SELECT estado FROM conversas_atendimento WHERE loja_id=? AND contato_id=?')
        .get(loja, contato),
    ).toEqual({ estado: 'aguardando_humano' });
    expect(
      leitura
        .prepare(
          'SELECT COUNT(*) AS total FROM preferencias_atendimento WHERE loja_id=? AND contato_id=?',
        )
        .get(loja, contato),
    ).toEqual({ total: 1 });
    expect(leitura.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
  } finally {
    leitura.close();
  }
});
