import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { diagnosticarFirebird } from './diagnostico-firebird';

describe('diagnosticarFirebird', () => {
  it('encontra gbak e isql no bin do diretório configurado', () => {
    const inicio = 'C:\\Ferramentas\\Firebird_5_0';
    const caminhos = new Set([join(inicio, 'bin', 'gbak.exe'), join(inicio, 'bin', 'isql.exe')]);

    const resultado = diagnosticarFirebird({
      ambiente: { FIREBIRD_HOME: inicio },
      existe: (caminho) => caminhos.has(caminho),
      listar: () => [],
      plataforma: 'win32',
    });

    expect(resultado).toMatchObject({
      disponivel: true,
      versaoPrincipal: 5,
      diretorioBinarios: join(inicio, 'bin'),
    });
  });

  it('não considera instalação incompleta como disponível', () => {
    const inicio = 'C:\\Ferramentas\\Firebird_4_0';

    const resultado = diagnosticarFirebird({
      ambiente: { FIREBIRD_HOME: inicio },
      existe: (caminho) => caminho.endsWith('gbak.exe'),
      listar: () => [],
      plataforma: 'win32',
    });

    expect(resultado).toMatchObject({ disponivel: false, versaoPrincipal: null });
  });
});
