import { expect, test, type ElectronApplication } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { encerrarApp, launchApp } from './launch-app';

/**
 * §43 SMOKE — o app sobe, a janela renderiza e a fronteira do §58 está de pé.
 *
 * Este teste é a prova de que a cadeia inteira funciona:
 * electron-vite → main ESM → preload CJS sandboxado → contextBridge → React.
 * Se ele quebrar, nada mais importa.
 */

let app: ElectronApplication;

test.beforeAll(async () => {
  app = await launchApp();
});

test.afterAll(async () => {
  await encerrarApp(app);
});

test('executa o artefato solicitado com perfil de teste isolado', async () => {
  const estado = await app.evaluate(({ app }) => ({
    empacotado: app.isPackaged,
    perfil: app.getPath('userData'),
  }));
  expect(estado.empacotado).toBe(process.env['VHUB_E2E_EXECUTAVEL'] !== undefined);
  expect(estado.perfil).toContain('vhub-e2e-');
});

test('a janela principal abre e renderiza o app', async () => {
  const window = await app.firstWindow();
  await expect(window.locator('#root')).not.toBeEmpty();
  await expect(window.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeVisible();
});

test('§58 — o renderer não tem acesso a Node', async () => {
  const window = await app.firstWindow();

  const nodeGlobals = await window.evaluate(() => ({
    require: typeof (globalThis as Record<string, unknown>)['require'],
    process: typeof (globalThis as Record<string, unknown>)['process'],
    module: typeof (globalThis as Record<string, unknown>)['module'],
  }));

  expect(nodeGlobals).toEqual({
    require: 'undefined',
    process: 'undefined',
    module: 'undefined',
  });
});

test('§59 — a ponte do preload expõe apenas a API contratada', async () => {
  const window = await app.firstWindow();

  const bridge = await window.evaluate(() => {
    const api = (globalThis as Record<string, unknown>)['painel'];
    return {
      exists: api !== undefined,
      keys: api === undefined ? [] : Object.keys(api as object).sort(),
    };
  });

  expect(bridge.exists).toBe(true);
  // Se esta lista crescer, é porque alguém expôs algo sem contrato (§59).
  expect(bridge.keys).toEqual([
    'applicationInfo',
    'atendimento',
    'campanhas',
    'configuracaoIa',
    'consumer',
    'loja',
    'pedidos',
    'whatsapp',
  ]);
});

test('§17 — o preload sandboxado carregou de fato', async () => {
  /*
   * O Electron 43 não expõe API pública para ler de volta as webPreferences,
   * então a asserção aqui é comportamental — e prova mais que ler config:
   *
   *  - `window.painel` só existe se o contextBridge rodou;
   *  - o contextBridge só roda se contextIsolation estiver ligado;
   *  - o preload só carrega sob `sandbox: true` se for CommonJS (.cjs).
   *
   * Ou seja: se este teste passa, a cadeia inteira do §17/§58 está de pé.
   * Se alguém quebrar o formato do preload, ele fica vermelho aqui.
   */
  const window = await app.firstWindow();

  const applicationInfo = await window.evaluate(async () => {
    const api = (globalThis as Record<string, unknown>)['painel'] as
      { applicationInfo?: () => Promise<unknown> } | undefined;
    return api?.applicationInfo?.();
  });

  expect(applicationInfo).toEqual({ version: expect.any(String) });

  const windowCount = await app.evaluate(
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
  );
  expect(windowCount).toBe(1);
});

test('a navegação por teclado direciona o foco para o conteúdo selecionado', async () => {
  const window = await app.firstWindow();
  const botaoAtendimento = window.getByRole('button', { name: 'Atendimento' });

  await botaoAtendimento.focus();
  await botaoAtendimento.press('Enter');

  await expect(window.getByRole('heading', { level: 1, name: 'Atendimento' })).toBeFocused();
  await expect(botaoAtendimento).toHaveAttribute('aria-current', 'page');
  const atalhoConteudo = window.getByRole('link', { name: 'Pular para o conteúdo principal' });

  await expect(atalhoConteudo).toHaveAttribute('href', '#conteudo-principal');
  await atalhoConteudo.focus();
  await atalhoConteudo.press('Enter');

  await expect(window.getByRole('main')).toBeFocused();
});

test('expõe os testes operacionais sem iniciar envio ou download automaticamente', async () => {
  const window = await app.firstWindow();

  await window.getByRole('button', { name: 'Atendimento' }).click();
  await expect(window.getByText('WhatsApp Web', { exact: true })).toHaveCount(1);
  await expect(window.getByRole('button', { name: 'Gerar QR Code e conectar' })).toBeVisible();
  await expect(window.getByLabel('Identificador técnico da loja')).toHaveCount(0);
  await expect(window.getByLabel('Área do QR Code')).toContainText('O QR Code aparecerá aqui');
  await expect(window.getByRole('button', { name: 'Enviar teste agora' })).toBeDisabled();

  await window.getByRole('button', { name: 'Cardápio', exact: true }).click();
  await expect(window.getByRole('button', { name: 'Adicionar prato' })).toBeVisible();
  await window.getByRole('button', { name: 'Configurações', exact: true }).click();
  await window.getByRole('button', { name: 'Consumer e backup', exact: true }).click();
  await window.getByText('Ferramentas técnicas de diagnóstico').click();
  await expect(
    window.getByRole('textbox', { name: 'Link compartilhado do backup no Google Drive' }),
  ).toBeVisible();
  await expect(window.getByRole('button', { name: 'Testar fonte real' })).toBeDisabled();
});

test('protege e remove uma chave de IA no perfil temporário sem reexibir o valor', async () => {
  const window = await app.firstWindow();
  await window.getByRole('button', { name: 'Configurações' }).click();
  await window.getByRole('button', { name: 'Inteligência artificial', exact: true }).click();
  const entrada = window.getByLabel('API key Gemini');
  await expect(entrada).toBeEnabled();

  await entrada.fill('chave-e2e-descartavel');
  await window.getByRole('button', { name: 'Salvar chave Gemini' }).click();

  await expect(window.getByText('Chave Gemini protegida neste computador.')).toBeVisible();
  await expect(entrada).toHaveValue('');
  await expect(window.getByText('Configurada', { exact: true })).toBeVisible();
  await expect(window.getByText('chave-e2e-descartavel')).toHaveCount(0);

  await window.getByRole('button', { name: 'Remover chave Gemini' }).click();
  await expect(window.getByText('Chave Gemini removida deste computador.')).toBeVisible();
});

test('publica menu e cardápio pelo editor de Atendimento e recupera a configuração persistida', async () => {
  const window = await app.firstWindow();
  const dataCardapio = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  await window.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await window.getByRole('button', { name: 'Menu e cardápio', exact: true }).click();
  const salvar = window.getByRole('button', { name: 'Salvar e habilitar menu' });
  await expect(salvar).toBeEnabled();
  await window.getByLabel('Nome operacional da loja').fill('Loja E2E');
  await window.getByLabel('Saudação personalizada').fill('Bom dia! Seja bem-vindo.');
  await window.getByLabel('1 — Cardápio').fill('Cardápio de hoje');
  await window.getByLabel('Cardápio do dia', { exact: true }).fill('Confira os pratos do dia.');
  await window.getByLabel('Data do cardápio', { exact: true }).fill(dataCardapio);
  await window
    .getByLabel('Continuação após a confirmação do pedido')
    .fill('QT com fritas ou aipim; suco em garrafa para entrega.');
  await salvar.click();
  await expect(window.getByRole('status')).toContainText('Atendimento automático configurado');
  await window.getByRole('button', { name: 'Conexão e teste' }).click();
  await expect(window.getByRole('button', { name: 'Gerar QR Code e conectar' })).toBeVisible();
  await window.reload();
  await window.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await window.getByRole('button', { name: 'Menu e cardápio', exact: true }).click();
  await expect(salvar).toBeEnabled();
  await expect(window.getByLabel('Nome operacional da loja')).toHaveValue('Loja E2E');
  await expect(window.getByLabel('Saudação personalizada')).toHaveValue('Bom dia! Seja bem-vindo.');
  await expect(window.getByLabel('1 — Cardápio')).toHaveValue('Cardápio de hoje');
  await expect(window.getByLabel('Cardápio do dia', { exact: true })).toHaveValue(
    'Confira os pratos do dia.',
  );
  await expect(window.getByLabel('Data do cardápio', { exact: true })).toHaveValue(dataCardapio);
  await expect(window.getByLabel('Continuação após a confirmação do pedido')).toHaveValue(
    'QT com fritas ou aipim; suco em garrafa para entrega.',
  );
});

test('persiste a autorização financeira e avisa sobre ausência de origem válida sem acessar o Drive', async () => {
  const window = await app.firstWindow();
  await window.getByRole('button', { name: 'Configurações', exact: true }).click();
  await window.getByRole('button', { name: 'Consumer e backup', exact: true }).click();
  const financeiro = window.getByLabel(
    'Permitir saldo e compras pelo telefone verificado do cliente',
  );
  await expect(financeiro).toBeEnabled();
  await expect(window.getByLabel('Pasta do backup para acompanhamento diário')).toHaveValue('');
  await financeiro.check();
  await window.getByRole('button', { name: 'Salvar pasta e importar' }).click();
  await expect(
    window.getByText('Acompanhamento do Drive desativado para esta loja.'),
  ).toBeVisible();
  await window.reload();
  await expect(window.getByRole('alert')).toContainText('Consultas financeiras bloqueadas');
  await window.getByRole('button', { name: 'Configurações', exact: true }).click();
  await window.getByRole('button', { name: 'Consumer e backup', exact: true }).click();
  await expect(financeiro).toBeEnabled();
  await expect(financeiro).toBeChecked();
  await expect(window.getByRole('button', { name: 'Atualizar dados agora' })).toBeDisabled();
});

test('retoma somente a conversa confirmada pela ponte real e mantém preferências sem criar saída', async () => {
  const perfil = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(perfil).toContain('vhub-e2e-');
  const caminho = join(perfil, 'atendimento.sqlite');
  const banco = new DatabaseSync(caminho);
  const loja = banco.prepare('SELECT loja_id FROM configuracoes_atendimento LIMIT 1').get() as {
    loja_id: string;
  };
  banco
    .prepare('INSERT INTO conversas_atendimento VALUES (?, ?, ?, ?)')
    .run(loja.loja_id, '5511988888888', 'aguardando_humano', 1000);
  banco
    .prepare('INSERT INTO preferencias_atendimento VALUES (?, ?, ?, ?)')
    .run(loja.loja_id, '5511988888888', 'divulgacao', 1000);
  banco.close();
  const window = await app.firstWindow();
  await window.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await window.getByRole('button', { name: 'Conversas e retomada' }).click();
  await window.getByRole('button', { name: 'Atualizar conversas' }).click();
  await window.getByRole('button', { name: 'Retomar bot', exact: true }).click();
  await expect(window.getByRole('group', { name: 'Confirmar retomada' })).toContainText(
    '5511988888888',
  );
  await window.getByRole('button', { name: 'Confirmar retomada do bot' }).click();
  await expect(window.getByText('Nenhuma conversa suspensa.')).toBeVisible();
  await expect(window.getByRole('status')).toContainText('Nenhuma mensagem foi enviada agora');
  const leitura = new DatabaseSync(caminho, { readOnly: true });
  try {
    expect(leitura.prepare('SELECT estado FROM conversas_atendimento').get()).toEqual({
      estado: 'encerrada',
    });
    expect(
      leitura.prepare('SELECT COUNT(*) AS total FROM auditoria_retomadas_atendimento').get(),
    ).toEqual({ total: 1 });
    expect(leitura.prepare('SELECT COUNT(*) AS total FROM preferencias_atendimento').get()).toEqual(
      { total: 1 },
    );
    expect(leitura.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
  } finally {
    leitura.close();
  }
  await window.reload();
  await window.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await window.getByRole('button', { name: 'Conversas e retomada' }).click();
  await expect(window.getByText('Nenhuma conversa suspensa.')).toBeVisible();
});
test('assumir pela interface real pausa somente a conversa escolhida, sem envio e com MENU disponível', async () => {
  const perfil = await app.evaluate(({ app }) => app.getPath('userData'));
  expect(perfil).toContain('vhub-e2e-');
  const caminho = join(perfil, 'atendimento.sqlite');
  const banco = new DatabaseSync(caminho);
  const loja = banco.prepare('SELECT loja_id FROM configuracoes_atendimento LIMIT 1').get() as {
    loja_id: string;
  };
  banco
    .prepare('INSERT INTO conversas_atendimento VALUES (?,?,?,?)')
    .run(loja.loja_id, '5511777777777', 'aguardando_humano', 2000);
  banco.close();
  const window = await app.firstWindow();
  await window.getByRole('button', { name: 'Atualizar conversas' }).click();
  await window.getByRole('button', { name: 'Assumir atendimento', exact: true }).click();
  await expect(window.getByRole('group', { name: 'Confirmar atendimento' })).toContainText(
    'MENU continua disponível',
  );
  await window.getByRole('button', { name: 'Confirmar atendimento humano' }).click();
  await expect(window.getByRole('status')).toContainText('Atendimento assumido');
  await expect(
    window.getByRole('button', { name: 'Assumir atendimento', exact: true }),
  ).toHaveCount(0);
  const leitura = new DatabaseSync(caminho, { readOnly: true });
  try {
    expect(
      leitura
        .prepare('SELECT estado FROM conversas_atendimento WHERE contato_id=?')
        .get('5511777777777'),
    ).toEqual({ estado: 'humana' });
    expect(
      leitura
        .prepare('SELECT origem FROM auditoria_ciclos_atendimento WHERE contato_id=?')
        .get('5511777777777'),
    ).toEqual({ origem: 'operador_assumiu' });
    expect(leitura.prepare('SELECT COUNT(*) total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
  } finally {
    leitura.close();
  }
  await window.reload();
  await window.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await window.getByRole('button', { name: 'Conversas e retomada' }).click();
  await expect(window.getByText(/5511777777777.*Atendimento humano/)).toBeVisible();
});
