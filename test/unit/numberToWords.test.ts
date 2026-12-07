import { test } from 'node:test';
import assert from 'node:assert/strict';
import { integerToWords, amountToWords } from '../../src/shared/numberToWords.ts';

test('integers spelled out in Portuguese', () => {
  const cases = {
    0: 'zero', 1: 'um', 15: 'quinze', 21: 'vinte e um', 100: 'cem', 101: 'cento e um',
    250: 'duzentos e cinquenta', 1000: 'mil', 1001: 'mil e um', 1200: 'mil e duzentos',
    1250: 'mil duzentos e cinquenta', 2050: 'dois mil e cinquenta',
    1_000_000: 'um milhão', 2_000_000: 'dois milhões',
    2_345_678: 'dois milhões trezentos e quarenta e cinco mil seiscentos e setenta e oito',
    1_000_100: 'um milhão e cem',
  };
  for (const [n, expected] of Object.entries(cases)) assert.equal(integerToWords(Number(n)), expected, `n=${n}`);
});

test('BRL amounts spelled out', () => {
  assert.equal(amountToWords(0), 'zero real');
  assert.equal(amountToWords(1), 'um centavo');
  assert.equal(amountToWords(100), 'um real');
  assert.equal(amountToWords(150), 'um real e cinquenta centavos');
  assert.equal(amountToWords(123456), 'mil duzentos e trinta e quatro reais e cinquenta e seis centavos');
  assert.equal(amountToWords(100_000_000), 'um milhão de reais');
  assert.equal(amountToWords(250_000_000), 'dois milhões e quinhentos mil reais');
});

test('rejects invalid amounts', () => {
  assert.throws(() => amountToWords(-1), RangeError);
  assert.throws(() => amountToWords(1.5), RangeError);
});
