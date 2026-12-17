import { describe, expect, it, vi } from 'vitest';
import type {
  FonteConsultaConsumer,
  OrigemConsultaConsumer,
  SolicitacaoConsultaConsumer,
} from '@contracts/fonte-consulta-consumer';
import { criarSeletorFonteConsumer } from './selecionar-fonte-consumer';

const agora = 10000;
const consulta: SolicitacaoConsultaConsumer = {
  lojaId: 'loja-sintetica',
  finalidade: 'endereco_cadastrado',
  chave: 'cadastro-42',
  revisaoIdentidade: 'identidade-v1',
};

function fonteFake(fonteId: string, tipo: OrigemConsultaConsumer['tipo'] = 'replica_autorizada') {
  const manifesto = {
    lojaId: consulta.lojaId,
    origem: { fonteId, tipo, versaoSchema: 'consumer-v1' },
    finalidades: ['endereco_cadastrado'] as const,
    validadeMaximaMs: 1000,
  };
  const encontrada = {
    consulta,
    origem: manifesto.origem,
    estado: 'encontrado' as const,
    identidade: 'unica' as const,
    dadosEmMs: agora - 100,
    dados: { endereco: 'Rua sintética, 42' },
  };
  const consultar = vi.fn<FonteConsultaConsumer['consultar']>().mockResolvedValue(encontrada);
  return { manifesto, consultar, encontrada };
}

function preparar() {
  const principal = fonteFake('principal');
  const contingencia = fonteFake('backup', 'snapshot');
  const revalidarContexto = vi.fn(() => Promise.resolve(true));
  const configuracao = { principal, contingencia, agora: () => agora, revalidarContexto };
  return { ...configuracao, seletor: criarSeletorFonteConsumer(configuracao) };
}

function validarEndereco(valor: unknown): { endereco: string } {
  if (typeof valor !== 'object' || valor === null || !('endereco' in valor))
    throw new Error('Dado inválido.');
  const endereco = valor.endereco;
  if (typeof endereco !== 'string' || !endereco.trim()) throw new Error('Endereço inválido.');
  return { endereco };
}

describe('seleção central de fontes Consumer', () => {
  it('classifica rejeição assíncrona do validador sem dado bruto ou contingência', async () => {
    const { seletor, contingencia } = preparar();
    const selecao = await seletor.consultar(consulta, async () => {
      await Promise.resolve();
      throw new Error('segredo-sintetico-no-validador');
    });
    expect(selecao.resultado).toMatchObject({ estado: 'incompativel', motivo: 'dados_invalidos' });
    expect(JSON.stringify(selecao)).not.toContain('segredo-sintetico');
    expect(selecao.resultado).not.toHaveProperty('dados');
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('aguarda a validação assíncrona antes de retornar encontrado', async () => {
    const { seletor } = preparar();
    const selecao = await seletor.consultar(consulta, async (valor) => {
      await Promise.resolve();
      return validarEndereco(valor);
    });
    expect(selecao.resultado).toMatchObject({
      estado: 'encontrado',
      dados: { endereco: 'Rua sintética, 42' },
    });
  });

  it('troca de contexto durante validação assíncrona impede o resultado e a contingência', async () => {
    const principal = fonteFake('principal');
    const contingencia = fonteFake('backup', 'snapshot');
    let vigente = true;
    const seletor = criarSeletorFonteConsumer({
      principal,
      contingencia,
      agora: () => agora,
      revalidarContexto: () => Promise.resolve(vigente),
    });
    const selecao = await seletor.consultar(consulta, async (valor) => {
      await Promise.resolve();
      vigente = false;
      return validarEndereco(valor);
    });
    expect(selecao.resultado).toMatchObject({
      estado: 'incompativel',
      motivo: 'contexto_alterado',
    });
    expect(selecao.resultado).not.toHaveProperty('dados');
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('dado vencido durante validação assíncrona não é promovido', async () => {
    const principal = fonteFake('principal');
    const contingencia = fonteFake('backup', 'snapshot');
    let relogio = agora;
    const seletor = criarSeletorFonteConsumer({
      principal,
      contingencia,
      agora: () => relogio,
      revalidarContexto: () => Promise.resolve(true),
    });
    const selecao = await seletor.consultar(consulta, async (valor) => {
      await Promise.resolve();
      relogio += 1001;
      return validarEndereco(valor);
    });
    expect(selecao.resultado.estado).toBe('vencido');
    expect(selecao.resultado).not.toHaveProperty('dados');
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('substitui o payload de endereço por catálogo somente na finalidade declarada', async () => {
    const fonte = fonteFake('catalogo-local', 'snapshot');
    const solicitacao: SolicitacaoConsultaConsumer = {
      ...consulta,
      finalidade: 'catalogo_produtos',
      chave: 'publicados',
      revisaoIdentidade: 'catalogo-v1',
    };
    const catalogo: FonteConsultaConsumer = {
      manifesto: { ...fonte.manifesto, finalidades: ['catalogo_produtos'] },
      consultar: vi.fn().mockResolvedValue({
        ...fonte.encontrada,
        consulta: solicitacao,
        dados: [{ codigo: '00042', nome: 'Produto sintético' }],
      }),
    };
    const seletor = criarSeletorFonteConsumer({
      principal: catalogo,
      agora: () => agora,
      revalidarContexto: () => Promise.resolve(true),
    });
    const selecao = await seletor.consultar(solicitacao, (valor) => {
      if (!Array.isArray(valor) || valor.length !== 1) throw new Error('Catálogo inválido.');
      const item: unknown = valor[0];
      if (
        typeof item !== 'object' ||
        item === null ||
        !('codigo' in item) ||
        typeof item.codigo !== 'string' ||
        !('nome' in item) ||
        typeof item.nome !== 'string'
      )
        throw new Error('Produto inválido.');
      return [{ codigo: item.codigo, nome: item.nome }];
    });
    expect(selecao.resultado).toMatchObject({
      estado: 'encontrado',
      consulta: solicitacao,
      dados: [{ codigo: '00042', nome: 'Produto sintético' }],
    });
  });

  it.each(['antes', 'depois'])(
    'falha do relógio %s da consulta bloqueia promoção',
    async (momento) => {
      const { principal, contingencia } = preparar();
      const relogio = vi.fn(() => agora);
      if (momento === 'depois') relogio.mockReturnValueOnce(agora);
      relogio.mockImplementationOnce(() => {
        throw new Error('Relógio sintético indisponível.');
      });
      const seletor = criarSeletorFonteConsumer({
        principal,
        contingencia,
        agora: relogio,
        revalidarContexto: () => Promise.resolve(true),
      });
      expect((await seletor.consultar(consulta, validarEndereco)).resultado).toMatchObject({
        estado: 'incompativel',
        motivo: 'data_invalida',
      });
      expect(contingencia.consultar).not.toHaveBeenCalled();
    },
  );

  it('prefere a fonte principal, valida payload e conserva origem/data', async () => {
    const { principal, contingencia, seletor, revalidarContexto } = preparar();
    const resultado = await seletor.consultar(consulta, validarEndereco);
    expect(resultado).toMatchObject({
      resultado: { ...principal.encontrada, dados: { endereco: 'Rua sintética, 42' } },
      emContingencia: false,
      tentativas: [{ fonteId: 'principal', estado: 'encontrado', consultadaEmMs: agora }],
    });
    expect(principal.consultar).toHaveBeenCalledWith(consulta);
    expect(contingencia.consultar).not.toHaveBeenCalled();
    expect(revalidarContexto).toHaveBeenCalledTimes(3);
  });

  it('usa backup somente após indisponibilidade declarada e volta a testar a principal', async () => {
    const { principal, contingencia, seletor } = preparar();
    principal.consultar.mockResolvedValueOnce({
      consulta,
      origem: principal.manifesto.origem,
      estado: 'indisponivel',
      motivo: 'sem_conexao',
    });
    const alternativa = await seletor.consultar(consulta, validarEndereco);
    expect(alternativa.emContingencia).toBe(true);
    expect(alternativa.resultado.origem.fonteId).toBe('backup');
    expect(alternativa.tentativas.map((t) => t.estado)).toEqual(['indisponivel', 'encontrado']);
    const recuperada = await seletor.consultar(consulta, validarEndereco);
    expect(recuperada.emContingencia).toBe(false);
    expect(recuperada.resultado.origem.fonteId).toBe('principal');
    expect(contingencia.consultar).toHaveBeenCalledOnce();
  });

  it.each(['nao_encontrado', 'excluido'] as const)(
    'não ressuscita cadastro do backup após ausência autoritativa: %s',
    async (motivo) => {
      const { principal, contingencia, seletor } = preparar();
      principal.consultar.mockResolvedValue({
        consulta,
        origem: principal.manifesto.origem,
        estado: 'ausente',
        motivo,
        dadosEmMs: agora,
      });
      const selecao = await seletor.consultar(consulta, validarEndereco);
      expect(selecao.resultado).toMatchObject({ estado: 'ausente', motivo });
      expect(contingencia.consultar).not.toHaveBeenCalled();
    },
  );

  it.each(['encontrado', 'ausente', 'vencido'] as const)(
    'fonte principal vencida bloqueia backup vigente: %s',
    async (estado) => {
      const { principal, contingencia, seletor } = preparar();
      const base = { consulta, origem: principal.manifesto.origem, dadosEmMs: agora - 1001 };
      principal.consultar.mockResolvedValue(
        estado === 'encontrado'
          ? { ...principal.encontrada, dadosEmMs: base.dadosEmMs }
          : estado === 'ausente'
            ? { ...base, estado, motivo: 'excluido' }
            : { ...base, estado },
      );
      const selecao = await seletor.consultar(consulta, validarEndereco);
      expect(selecao.resultado.estado).toBe('vencido');
      expect(selecao.resultado).not.toHaveProperty('dados');
      expect(contingencia.consultar).not.toHaveBeenCalled();
    },
  );

  it('rejeita identidade ambígua sem tentar outro cadastro no backup', async () => {
    const { principal, contingencia, seletor } = preparar();
    principal.consultar.mockResolvedValue({
      consulta,
      origem: principal.manifesto.origem,
      estado: 'incompativel',
      motivo: 'identidade_ambigua',
    });
    expect((await seletor.consultar(consulta, validarEndereco)).resultado).toMatchObject({
      estado: 'incompativel',
      motivo: 'identidade_ambigua',
    });
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it.each([
    { lojaId: 'outra-loja' },
    { finalidade: 'catalogo_produtos' },
    { chave: 'outro-cadastro' },
    { revisaoIdentidade: 'identidade-v2' },
  ])('recusa resposta de contexto divergente %s', async (diferenca) => {
    const { principal, contingencia, seletor } = preparar();
    principal.consultar.mockResolvedValue({
      ...principal.encontrada,
      consulta: { ...consulta, ...diferenca },
    });
    expect((await seletor.consultar(consulta, validarEndereco)).resultado).toMatchObject({
      estado: 'incompativel',
      motivo: 'contexto_alterado',
    });
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it.each(['fonteId', 'tipo', 'versaoSchema'] as const)(
    'revalida origem e schema por fonte antes de promover o resultado: %s',
    async (campo) => {
      const { principal, contingencia, seletor } = preparar();
      const diferenca = campo === 'tipo' ? 'snapshot' : 'outra-versao';
      principal.consultar.mockResolvedValue({
        ...principal.encontrada,
        origem: { ...principal.manifesto.origem, [campo]: diferenca },
      });
      expect((await seletor.consultar(consulta, validarEndereco)).resultado.estado).toBe(
        'incompativel',
      );
      expect(contingencia.consultar).not.toHaveBeenCalled();
    },
  );

  it('schema divergente não autoriza fallback mesmo se a fonte se declara indisponível', async () => {
    const { principal, contingencia, seletor } = preparar();
    principal.consultar.mockResolvedValue({
      consulta,
      origem: { ...principal.manifesto.origem, versaoSchema: 'nao-homologado' },
      estado: 'indisponivel',
      motivo: 'sem_conexao',
    });
    expect((await seletor.consultar(consulta, validarEndereco)).resultado).toMatchObject({
      estado: 'incompativel',
      motivo: 'schema_incompativel',
    });
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('identidade alterada durante await bloqueia o dado e a contingência', async () => {
    const { principal, contingencia } = preparar();
    let revisao = consulta.revisaoIdentidade;
    principal.consultar.mockImplementation(async () => {
      await Promise.resolve();
      revisao = 'identidade-v2';
      return principal.encontrada;
    });
    const seletor = criarSeletorFonteConsumer({
      principal,
      contingencia,
      agora: () => agora,
      revalidarContexto: (contexto) => Promise.resolve(contexto.revisaoIdentidade === revisao),
    });
    expect((await seletor.consultar(consulta, validarEndereco)).resultado).toMatchObject({
      estado: 'incompativel',
      motivo: 'contexto_alterado',
    });
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('avalia o frescor depois do await sem aceitar dado que expirou durante a leitura', async () => {
    const { principal, contingencia } = preparar();
    const instantes = vi
      .fn()
      .mockReturnValueOnce(agora)
      .mockReturnValue(agora + 2000);
    const seletor = criarSeletorFonteConsumer({
      principal,
      contingencia,
      agora: instantes,
      revalidarContexto: () => Promise.resolve(true),
    });
    expect((await seletor.consultar(consulta, validarEndereco)).resultado.estado).toBe('vencido');
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it.each([agora + 1, 0, -1, NaN, Infinity])(
    'recusa data futura ou inválida: %s',
    async (dadosEmMs) => {
      const { principal, contingencia, seletor } = preparar();
      principal.consultar.mockResolvedValue({ ...principal.encontrada, dadosEmMs });
      expect((await seletor.consultar(consulta, validarEndereco)).resultado.estado).toBe(
        'incompativel',
      );
      expect(contingencia.consultar).not.toHaveBeenCalled();
    },
  );

  it('payload inválido não vira ausência nem aciona contingência', async () => {
    const { principal, contingencia, seletor } = preparar();
    principal.consultar.mockResolvedValue({ ...principal.encontrada, dados: { endereco: null } });
    const selecao = await seletor.consultar(consulta, validarEndereco);
    expect(selecao.resultado).toMatchObject({ estado: 'incompativel', motivo: 'dados_invalidos' });
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('throw desconhecido é falha sanitizada, sem fallback e sem dado bruto no diagnóstico', async () => {
    const { principal, contingencia, seletor } = preparar();
    principal.consultar.mockRejectedValue(new Error('credencial-ou-cliente-sintetico'));
    const selecao = await seletor.consultar(consulta, validarEndereco);
    expect(selecao.resultado).toMatchObject({
      estado: 'incompativel',
      motivo: 'falha_nao_classificada',
    });
    expect(JSON.stringify(selecao)).not.toContain('credencial-ou-cliente-sintetico');
    expect(JSON.stringify(selecao.tentativas)).not.toContain(consulta.chave);
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('não consulta fonte quando contexto já está inválido', async () => {
    const { principal, contingencia, revalidarContexto, seletor } = preparar();
    revalidarContexto.mockResolvedValue(false);
    expect((await seletor.consultar(consulta, validarEndereco)).resultado.estado).toBe(
      'incompativel',
    );
    expect(principal.consultar).not.toHaveBeenCalled();
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('não compartilha o objeto recebido da fonte com o consumidor', async () => {
    const { principal, seletor } = preparar();
    const selecao = await seletor.consultar(consulta, validarEndereco);
    principal.encontrada.dados.endereco = 'Outra rua sintética';
    expect(selecao.resultado).toMatchObject({ dados: { endereco: 'Rua sintética, 42' } });
  });

  it('recusa loja e finalidade não declaradas sem tocar nas fontes', async () => {
    const { principal, contingencia, seletor } = preparar();
    for (const solicitacao of [
      { ...consulta, lojaId: 'outra-loja' },
      { ...consulta, finalidade: 'catalogo_produtos' as const },
    ])
      expect((await seletor.consultar(solicitacao, validarEndereco)).resultado).toMatchObject({
        estado: 'incompativel',
        motivo: 'finalidade_nao_autorizada',
      });
    expect(principal.consultar).not.toHaveBeenCalled();
    expect(contingencia.consultar).not.toHaveBeenCalled();
  });

  it('recusa consulta inválida antes de ler fonte', async () => {
    const { principal, seletor } = preparar();
    await expect(seletor.consultar({ ...consulta, chave: '' }, validarEndereco)).rejects.toThrow(
      'Consulta Consumer inválida.',
    );
    expect(principal.consultar).not.toHaveBeenCalled();
  });
});
