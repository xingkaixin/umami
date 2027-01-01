import { expect, test } from 'vitest';
import { toCsv } from './csv';

test('escapes spreadsheet formulas while retaining negative numbers', () => {
  expect(toCsv([{ name: '=1+1', amount: -2 }], { header: true })).toBe(`name,amount\r\n"'=1+1",-2`);
});
