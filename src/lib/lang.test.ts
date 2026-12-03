import { enUS, fr, gl } from 'date-fns/locale';
import { describe, expect, test } from 'vitest';
import { getDateLocale, getTextDirection, languages, loadDateLocale } from './lang';

describe('getDateLocale', () => {
  test('preserves weekStartsOn synchronously before lazy locale load', () => {
    expect(getDateLocale('de-DE').options?.weekStartsOn).toBe(1);
    expect(getDateLocale('fa-IR').options?.weekStartsOn).toBe(6);
  });

  test('returns the configured date-fns locale after loading', async () => {
    await loadDateLocale('fr-FR');
    expect(getDateLocale('fr-FR')).toBe(fr);
  });

  test('falls back to en-US for unknown locales', () => {
    expect(getDateLocale('xx-XX')).toBe(enUS);
  });

  test('falls back to en-US when a language has no dateLocale', () => {
    expect(getDateLocale('fo-FO')).toBe(enUS);
    expect(getDateLocale('si-LK')).toBe(enUS);
    expect(getDateLocale('ur-PK')).toBe(enUS);
  });

  test('uses the Galician locale for ga-ES', async () => {
    expect(languages['ga-ES'].label).toBe('Galician (Spain)');
    await loadDateLocale('ga-ES');
    expect(getDateLocale('ga-ES')).toBe(gl);
  });
});

describe('getTextDirection', () => {
  test('returns rtl for right-to-left languages', () => {
    expect(getTextDirection('ar-SA')).toBe('rtl');
    expect(getTextDirection('fa-IR')).toBe('rtl');
    expect(getTextDirection('he-IL')).toBe('rtl');
    expect(getTextDirection('ur-PK')).toBe('rtl');
  });

  test('returns ltr for left-to-right languages', () => {
    expect(getTextDirection('en-US')).toBe('ltr');
    expect(getTextDirection('fr-FR')).toBe('ltr');
  });

  test('falls back to ltr for unknown locales', () => {
    expect(getTextDirection('xx-XX')).toBe('ltr');
  });
});
