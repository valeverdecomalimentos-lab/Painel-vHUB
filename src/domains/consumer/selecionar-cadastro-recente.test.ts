import { describe, expect, it } from 'vitest';
import { selecionarCadastroRecente } from './selecionar-cadastro-recente';

const ORIGEM = Date.UTC(2026, 9, 16, 12);
const ANTIGO = { id: 120, criadoEm: '2020-01-01T10:00:00' };
const RECENTE = { id: 5, criadoEm: '2026-10-15T10:00:00' };

describe('cadastro mais recente entre correspondências ativas', () => {
  it('seleciona por criação sem depender do código ou da ordem', () => {
    expect(selecionarCadastroRecente([ANTIGO, RECENTE], ORIGEM)).toBe(RECENTE);
    expect(selecionarCadastroRecente([RECENTE, ANTIGO], ORIGEM)).toBe(RECENTE);
  });
  it('preserva o caminho de vínculo único sem exigir data de criação', () => {
    const unico = { criadoEm: null };
    expect(selecionarCadastroRecente([unico], null)).toBe(unico);
    expect(selecionarCadastroRecente<typeof ANTIGO>([], ORIGEM)).toBeUndefined();
  });
  it.each([
    null,
    undefined,
    '',
    'invalida',
    '2026-02-30T12:00:00',
    '2026-10-15T24:00:00',
    '2027-01-01T10:00:00',
  ])('bloqueia duplicidade com origem de cadastro inválida %s', (criadoEm) => {
    expect(
      selecionarCadastroRecente(
        [{ criadoEm: ANTIGO.criadoEm }, criadoEm === undefined ? {} : { criadoEm }],
        ORIGEM,
      ),
    ).toBeUndefined();
  });
  it('empate na data mais recente bloqueia, mas empate entre antigos não bloqueia', () => {
    expect(selecionarCadastroRecente([RECENTE, { ...RECENTE, id: 8 }], ORIGEM)).toBeUndefined();
    expect(selecionarCadastroRecente([ANTIGO, { ...ANTIGO, id: 9 }, RECENTE], ORIGEM)).toBe(
      RECENTE,
    );
  });
  it('interpreta criação local em São Paulo e aceita equivalente explícito em UTC', () => {
    expect(
      selecionarCadastroRecente(
        [{ criadoEm: '2026-10-15T10:00:00' }, { criadoEm: '2026-10-15T13:00:00Z' }],
        ORIGEM,
      ),
    ).toBeUndefined();
  });
  it('não escolhe entre duplicados sem origem verificável do snapshot', () => {
    expect(selecionarCadastroRecente([ANTIGO, RECENTE], null)).toBeUndefined();
  });
});
