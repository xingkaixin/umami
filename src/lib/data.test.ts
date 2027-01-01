import { describe, expect, test } from 'vitest';
import { DATA_TYPE, FIELD_LENGTH } from './constants';
import { flattenJSON, getStoredStringValue, isValidDateValue } from './data';

describe('getStoredStringValue', () => {
  test('truncates oversized string values to the storage limit', () => {
    expect(
      getStoredStringValue('x'.repeat(FIELD_LENGTH.stringValue + 25), DATA_TYPE.string),
    ).toHaveLength(FIELD_LENGTH.stringValue);
  });

  test('drops oversized array payloads instead of storing invalid truncated JSON', () => {
    const oversizedArray = JSON.stringify([`x${'y'.repeat(FIELD_LENGTH.stringValue)}`]);

    expect(getStoredStringValue(oversizedArray, DATA_TYPE.array)).toBeNull();
  });
});

test('keeps the first 50 flattened properties across nested objects', () => {
  const nested = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`key${i}`, i]));
  const rows = flattenJSON({ first: 1, nested, last: 2 });
  expect(rows).toHaveLength(50);
  expect(rows.at(-1).key).toBe('nested.key48');
});

test('validates calendar days before applying the timezone offset', () => {
  expect(isValidDateValue('2026-02-30T00:00:00Z')).toBe(false);
  expect(isValidDateValue('2024-02-29T00:00:00+08:00')).toBe(true);
});
