import { describe, expect, test } from 'vitest';
import { DATA_TYPE, OPERATORS } from './constants';
import {
  filtersArrayToObject,
  filtersObjectToArray,
  joinFilterValues,
  parsePropertyFilters,
  parseSessionPropertyFilters,
  parseUniversalEventPropertyFilters,
  serializePropertyFilters,
  serializeSessionPropertyFilters,
  serializeUniversalEventPropertyFilters,
  splitFilterValues,
} from './params';

describe('session property filter params', () => {
  test('serializes and parses session property filters', () => {
    const filters = [
      {
        propertyName: 'user.id',
        dataType: DATA_TYPE.string,
        operator: OPERATORS.equals,
        value: 'abc.123,xyz',
      },
      {
        propertyName: 'created at',
        dataType: DATA_TYPE.date,
        operator: OPERATORS.before,
        value: '2026-07-01',
      },
    ];

    const params = serializeSessionPropertyFilters(filters);

    expect(params).toEqual({
      spf0: '1.eq.user%2Eid.abc.123,xyz',
      spf1: '4.bf.created%20at.2026-07-01',
    });
    expect(parseSessionPropertyFilters(params)).toEqual(filters);
  });

  test('ignores malformed session property filters', () => {
    expect(
      parseSessionPropertyFilters({
        spf0: 'eq.user%2Eid.value',
        spf1: '1.unknown.email.value',
        spf2: '1.eq',
      }),
    ).toEqual([]);
  });

  test('serializes and parses universal event property filters', () => {
    const filters = [
      {
        propertyName: 'plan.id',
        dataType: DATA_TYPE.string,
        operator: OPERATORS.equals,
        value: 'pro,team',
      },
    ];

    const params = serializeUniversalEventPropertyFilters(filters);

    expect(params).toEqual({
      epf0: '1.eq.plan%2Eid.pro,team',
    });
    expect(parseUniversalEventPropertyFilters(params)).toEqual(filters);
  });

  test('ignores malformed universal event property filters', () => {
    expect(
      parseUniversalEventPropertyFilters({
        epf0: 'eq.plan%2Eid.value',
        epf1: '1.unknown.email.value',
        epf2: '1.eq',
      }),
    ).toEqual([]);
  });
});

describe('filtersObjectToArray', () => {
  // name and paramName become SQL placeholder names ({{name}} / {name:Type}).
  // Object filters arrive from request bodies (compat Reports API), so letting them
  // pick those names allows breaking out of the placeholder into raw SQL.
  const injection = 'p}} or 1=1 --';

  test('ignores client-supplied paramName in object filters', () => {
    const [filter] = filtersObjectToArray({
      entry: { name: 'entry', operator: OPERATORS.contains, value: 'x', paramName: injection },
    } as any);

    expect(filter.name).toBe('entry');
    expect(filter.paramName).toBeUndefined();
  });

  test('ignores client-supplied name in object filters', () => {
    const [filter] = filtersObjectToArray({
      entry: { name: injection, operator: OPERATORS.contains, value: 'x' },
    } as any);

    expect(filter.name).toBe('entry');
    expect(filter.paramName).toBeUndefined();
  });

  test('keeps numbered keys as distinct params for repeated filters', () => {
    const [filter] = filtersObjectToArray({
      path1: { name: 'path', operator: OPERATORS.equals, value: '/a', paramName: injection },
    } as any);

    expect(filter.name).toBe('path');
    expect(filter.paramName).toBe('path1');
    expect(filter.value).toBe('/a');
  });

  test('ignores client-supplied prefix and extra keys in object filters', () => {
    const [filter] = filtersObjectToArray(
      {
        path: {
          name: 'path',
          operator: OPERATORS.equals,
          value: '/a',
          prefix: '1=1 or ',
          extra: 'ignored',
        },
      } as any,
      { prefix: 'e.' },
    );

    expect(filter).toEqual({
      name: 'path',
      paramName: undefined,
      column: 'url_path',
      operator: OPERATORS.equals,
      value: '/a',
      prefix: 'e.',
    });
  });
});

describe('property filter params', () => {
  const filter = (propertyName: string, value = 'x') => ({
    propertyName,
    dataType: DATA_TYPE.string,
    operator: OPERATORS.equals,
    value,
  });

  test('keeps trailing digits of property names', () => {
    const filters = [filter('player-1'), filter('step2', 'b'), filter('item_10', 'c')];

    expect(parsePropertyFilters(serializePropertyFilters(filters))).toEqual(filters);
  });

  test('distinguishes repeated filters from property names ending in digits', () => {
    const filters = [filter('a', '1'), filter('a', '2'), filter('a1', '3'), filter('a1', '4')];
    const params = serializePropertyFilters(filters);

    expect(Object.keys(params)).toHaveLength(4);
    expect(parsePropertyFilters(params)).toEqual(filters);
  });

  test('preserves key format for names without trailing digits', () => {
    const params = serializePropertyFilters([filter('plan'), filter('plan'), filter('plan')]);

    expect(Object.keys(params)).toEqual(['pf_plan', 'pf_plan1', 'pf_plan2']);
  });
});

describe('filter value lists', () => {
  test.each([
    [['Shoes, Bags & More']],
    [['Shoes, Bags & More', 'Home']],
    [['C:\\temp', 'ends with \\', ',', '\\,']],
    [['']],
  ])('keeps every value intact: %j', values => {
    expect(splitFilterValues(joinFilterValues(values))).toEqual(values);
  });

  test('reads lists saved before commas were escaped', () => {
    expect(splitFilterValues('chrome,firefox')).toEqual(['chrome', 'firefox']);
    expect(splitFilterValues('C:\\temp,/home')).toEqual(['C:\\temp', '/home']);
  });

  test('keeps a value with a comma whole when converting segment filters', () => {
    const params = filtersArrayToObject([
      { name: 'title', operator: OPERATORS.equals, value: ['Shoes, Bags & More', 'Home'] },
    ]);

    expect(filtersObjectToArray(params)).toMatchObject([
      { name: 'title', operator: OPERATORS.equals, value: ['Shoes, Bags & More', 'Home'] },
    ]);
  });

  test('does not unescape text searches so regex escapes survive', () => {
    const params = filtersArrayToObject([
      { name: 'title', operator: OPERATORS.regex, value: 'a\\,b\\\\{1,2}' },
    ]);

    expect(filtersObjectToArray(params)).toMatchObject([{ value: 'a\\,b\\\\{1,2}' }]);
  });
});

test('keeps referrers with a non-string operator prefix intact', () => {
  expect(filtersObjectToArray({ referrer: 't.co' })).toMatchObject([
    { name: 'referrer', operator: OPERATORS.equals, value: ['t.co'] },
  ]);
});
