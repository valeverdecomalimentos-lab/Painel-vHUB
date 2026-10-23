import { expect, it } from 'vitest';
import { organizarListaLocal, organizacaoListaValida } from './organizacao-lista-hortifruti';

it.each([
  ['10bananas;0,5kg salsa', '10 bananas\n0,5 kg salsa'],
  [
    '6 bananas; repolho pequeno; 6 laranjas; salsa',
    '6 bananas\nrepolho pequeno\n6 laranjas\nsalsa',
  ],
  ['2 bananas; 2 bananas', '2 bananas\n2 bananas'],
  ['2 bananas sem maduras', '2 bananas sem maduras'],
])('organiza %s preservando todos os termos e números', (original, organizada) => {
  expect(organizacaoListaValida(original, organizada)).toBe(true);
});
it.each([
  ['10 bananas', '1 0 bananas'],
  ['0,5 kg banana', '5 kg banana'],
  ['2 kg banana', '2 g banana'],
  ['2 bananas 3 laranjas', '3 bananas 2 laranjas'],
  ['2 bananas 3 laranjas', '2 bananas 3\nlaranjas'],
  ['2 kg banana', '2\nkg banana'],
  ['2 bananas 2 bananas', '4 bananas'],
  ['2 bananas 2 bananas', '2 bananas'],
  ['2 bananas sem maduras', '2 bananas maduras'],
  ['bananas', 'banana prata'],
  ['1 abacaxi salsa', '1 abacaxi'],
  ['bananas', 'bananas\n1 salsa'],
  ['2 kg banana e 3 kg maca', '2 kg banana e 3 kg\nmaca'],
  ['3/4 abacate', '3 4 abacate'],
  ['banana sem madura; maca madura', 'banana\nsem madura maca madura'],
  ['2 bananas 2 bananas', '2 bananas\n2 bananas'],
  ['6 bananas repolho pequeno 6 laranjas salsa', '6 bananas\nrepolho pequeno\n6 laranjas\nsalsa'],
  ['banana sem madura; maca madura', 'banana sem madura maca madura'],
])('recusa mudança, corte ou perda de %s → %s', (original, organizada) => {
  expect(organizacaoListaValida(original, organizada)).toBe(false);
});
it('formatação local não inventa separação sem evidência ou quantidade', () => {
  expect(organizarListaLocal('6bananas; repolho pequeno; salsa')).toBe(
    '6 bananas\nrepolho pequeno\nsalsa',
  );
});
