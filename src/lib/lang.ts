import type { Locale } from 'date-fns';
import { enUS } from 'date-fns/locale/en-US';

export const languages: Record<string, { label: string; dir?: 'rtl'; weekStartsOn?: 0 | 1 | 6 }> = {
  'ar-SA': { label: 'العربية', dir: 'rtl' },
  'az-AZ': { label: 'Azərbaycan', weekStartsOn: 1 },
  'be-BY': { label: 'Беларуская', weekStartsOn: 1 },
  'bg-BG': { label: 'български език', weekStartsOn: 1 },
  'bn-BD': { label: 'বাংলা' },
  'bs-BA': { label: 'Bosanski', weekStartsOn: 1 },
  'ca-ES': { label: 'Català', weekStartsOn: 1 },
  'cs-CZ': { label: 'Čeština', weekStartsOn: 1 },
  'da-DK': { label: 'Dansk', weekStartsOn: 1 },
  'de-CH': { label: 'Schwiizerdütsch', weekStartsOn: 1 },
  'de-DE': { label: 'Deutsch', weekStartsOn: 1 },
  'el-GR': { label: 'Ελληνικά', weekStartsOn: 1 },
  'en-GB': { label: 'English (UK)', weekStartsOn: 1 },
  'en-US': { label: 'English (US)' },
  'es-ES': { label: 'Español', weekStartsOn: 1 },
  'fa-IR': { label: 'فارسی', dir: 'rtl', weekStartsOn: 6 },
  'fi-FI': { label: 'Suomi', weekStartsOn: 1 },
  'fo-FO': { label: 'Føroyskt' },
  'fr-FR': { label: 'Français', weekStartsOn: 1 },
  'ga-ES': { label: 'Galician (Spain)', weekStartsOn: 1 },
  'he-IL': { label: 'עברית', dir: 'rtl' },
  'hi-IN': { label: 'हिन्दी' },
  'hr-HR': { label: 'Hrvatski', weekStartsOn: 1 },
  'hu-HU': { label: 'Hungarian', weekStartsOn: 1 },
  'id-ID': { label: 'Bahasa Indonesia', weekStartsOn: 1 },
  'it-IT': { label: 'Italiano', weekStartsOn: 1 },
  'ja-JP': { label: '日本語' },
  'ka-GE': { label: 'ქართული', weekStartsOn: 1 },
  'km-KH': { label: 'ភាសាខ្មែរ' },
  'ko-KR': { label: '한국어' },
  'lt-LT': { label: 'Lietuvių', weekStartsOn: 1 },
  'mn-MN': { label: 'Монгол', weekStartsOn: 1 },
  'ms-MY': { label: 'Malay', weekStartsOn: 1 },
  'my-MM': { label: 'မြန်မာဘာသာ' },
  'nl-NL': { label: 'Nederlands', weekStartsOn: 1 },
  'nb-NO': { label: 'Norsk Bokmål', weekStartsOn: 1 },
  'pl-PL': { label: 'Polski', weekStartsOn: 1 },
  'pt-BR': { label: 'Português do Brasil' },
  'pt-PT': { label: 'Português' },
  'ro-RO': { label: 'Română', weekStartsOn: 1 },
  'ru-RU': { label: 'Русский', weekStartsOn: 1 },
  'si-LK': { label: 'සිංහල' },
  'sk-SK': { label: 'Slovenčina', weekStartsOn: 1 },
  'sl-SI': { label: 'Slovenščina', weekStartsOn: 1 },
  'sv-SE': { label: 'Svenska', weekStartsOn: 1 },
  'ta-IN': { label: 'தமிழ்', weekStartsOn: 1 },
  'th-TH': { label: 'ภาษาไทย' },
  'tr-TR': { label: 'Türkçe', weekStartsOn: 1 },
  'uk-UA': { label: 'українська', weekStartsOn: 1 },
  'ur-PK': { label: 'Urdu (Pakistan)', dir: 'rtl' },
  'uz-UZ': { label: 'O‘zbekcha', weekStartsOn: 1 },
  'vi-VN': { label: 'Tiếng Việt', weekStartsOn: 1 },
  'zh-CN': { label: '中文', weekStartsOn: 1 },
  'zh-TW': { label: '中文(繁體)', weekStartsOn: 1 },
};

const dateLocaleLoaders: Record<string, () => Promise<Locale>> = {
  'ar-SA': () => import('date-fns/locale/ar-SA').then(m => m.arSA),
  'az-AZ': () => import('date-fns/locale/az').then(m => m.az),
  'be-BY': () => import('date-fns/locale/be').then(m => m.be),
  'bg-BG': () => import('date-fns/locale/bg').then(m => m.bg),
  'bn-BD': () => import('date-fns/locale/bn').then(m => m.bn),
  'bs-BA': () => import('date-fns/locale/bs').then(m => m.bs),
  'ca-ES': () => import('date-fns/locale/ca').then(m => m.ca),
  'cs-CZ': () => import('date-fns/locale/cs').then(m => m.cs),
  'da-DK': () => import('date-fns/locale/da').then(m => m.da),
  'de-CH': () => import('date-fns/locale/de').then(m => m.de),
  'de-DE': () => import('date-fns/locale/de').then(m => m.de),
  'el-GR': () => import('date-fns/locale/el').then(m => m.el),
  'en-GB': () => import('date-fns/locale/en-GB').then(m => m.enGB),
  'es-ES': () => import('date-fns/locale/es').then(m => m.es),
  'fa-IR': () => import('date-fns/locale/fa-IR').then(m => m.faIR),
  'fi-FI': () => import('date-fns/locale/fi').then(m => m.fi),
  'fr-FR': () => import('date-fns/locale/fr').then(m => m.fr),
  'ga-ES': () => import('date-fns/locale/gl').then(m => m.gl),
  'he-IL': () => import('date-fns/locale/he').then(m => m.he),
  'hi-IN': () => import('date-fns/locale/hi').then(m => m.hi),
  'hr-HR': () => import('date-fns/locale/hr').then(m => m.hr),
  'hu-HU': () => import('date-fns/locale/hu').then(m => m.hu),
  'id-ID': () => import('date-fns/locale/id').then(m => m.id),
  'it-IT': () => import('date-fns/locale/it').then(m => m.it),
  'ja-JP': () => import('date-fns/locale/ja').then(m => m.ja),
  'ka-GE': () => import('date-fns/locale/ka').then(m => m.ka),
  'km-KH': () => import('date-fns/locale/km').then(m => m.km),
  'ko-KR': () => import('date-fns/locale/ko').then(m => m.ko),
  'lt-LT': () => import('date-fns/locale/lt').then(m => m.lt),
  'mn-MN': () => import('date-fns/locale/mn').then(m => m.mn),
  'ms-MY': () => import('date-fns/locale/ms').then(m => m.ms),
  'nl-NL': () => import('date-fns/locale/nl').then(m => m.nl),
  'nb-NO': () => import('date-fns/locale/nb').then(m => m.nb),
  'pl-PL': () => import('date-fns/locale/pl').then(m => m.pl),
  'pt-BR': () => import('date-fns/locale/pt-BR').then(m => m.ptBR),
  'pt-PT': () => import('date-fns/locale/pt').then(m => m.pt),
  'ro-RO': () => import('date-fns/locale/ro').then(m => m.ro),
  'ru-RU': () => import('date-fns/locale/ru').then(m => m.ru),
  'sk-SK': () => import('date-fns/locale/sk').then(m => m.sk),
  'sl-SI': () => import('date-fns/locale/sl').then(m => m.sl),
  'sv-SE': () => import('date-fns/locale/sv').then(m => m.sv),
  'ta-IN': () => import('date-fns/locale/ta').then(m => m.ta),
  'th-TH': () => import('date-fns/locale/th').then(m => m.th),
  'tr-TR': () => import('date-fns/locale/tr').then(m => m.tr),
  'uk-UA': () => import('date-fns/locale/uk').then(m => m.uk),
  'uz-UZ': () => import('date-fns/locale/uz').then(m => m.uz),
  'vi-VN': () => import('date-fns/locale/vi').then(m => m.vi),
  'zh-CN': () => import('date-fns/locale/zh-CN').then(m => m.zhCN),
  'zh-TW': () => import('date-fns/locale/zh-TW').then(m => m.zhTW),
};

const loadedDateLocales = new Map<string, Locale>([
  ['en-US', enUS],
  ['my-MM', enUS],
]);
const pendingDateLocales = new Map<string, Promise<Locale>>();

export function hasDateLocale(locale: string): boolean {
  return loadedDateLocales.has(locale) || !dateLocaleLoaders[locale];
}

export async function loadDateLocale(locale: string): Promise<Locale> {
  const cached = loadedDateLocales.get(locale);
  if (cached) {
    return cached;
  }

  const loader = dateLocaleLoaders[locale];
  if (!loader) {
    return enUS;
  }

  let pending = pendingDateLocales.get(locale);
  if (!pending) {
    pending = loader()
      .then(loaded => {
        loadedDateLocales.set(locale, loaded);
        pendingDateLocales.delete(locale);
        return loaded;
      })
      .catch(() => {
        pendingDateLocales.delete(locale);
        return enUS;
      });
    pendingDateLocales.set(locale, pending);
  }

  return pending;
}

let hour12: boolean | undefined;

const hour12Locales = new Map<Locale, Locale>();

// Overrides the clock of localized time tokens (p, pp, PPpp), which otherwise follow the
// locale's own convention. Pass undefined to follow the locale again.
export function setHour12(value: boolean | undefined) {
  hour12 = value;
  hour12Locales.clear();
}

function getHour12Locale(locale: Locale): Locale {
  let override = hour12Locales.get(locale);

  if (!override) {
    const patterns: Record<string, string> = hour12
      ? { short: 'h:mm a', medium: 'h:mm:ss a', long: 'h:mm:ss a zzz', full: 'h:mm:ss a zzzz' }
      : { short: 'HH:mm', medium: 'HH:mm:ss', long: 'HH:mm:ss zzz', full: 'HH:mm:ss zzzz' };

    override = {
      ...locale,
      formatLong: {
        ...locale.formatLong,
        time: ({ width }) => patterns[width] ?? locale.formatLong.time({ width }),
      },
    };

    hour12Locales.set(locale, override);
  }

  return override;
}

const fallbackWeekLocales = new Map<1 | 6, Locale>([
  [1, { ...enUS, options: { ...enUS.options, weekStartsOn: 1 } }],
  [6, { ...enUS, options: { ...enUS.options, weekStartsOn: 6 } }],
]);

export function getDateLocale(locale: string | Locale) {
  let dateLocale: Locale;

  if (typeof locale === 'string') {
    const loaded = loadedDateLocales.get(locale);
    if (loaded) {
      dateLocale = loaded;
    } else {
      const weekStartsOn = languages[locale]?.weekStartsOn;
      dateLocale =
        weekStartsOn === 1 || weekStartsOn === 6
          ? (fallbackWeekLocales.get(weekStartsOn) ?? enUS)
          : enUS;
    }
  } else {
    dateLocale = locale || enUS;
  }

  return hour12 === undefined ? dateLocale : getHour12Locale(dateLocale);
}

export function getTextDirection(locale: string) {
  return languages[locale]?.dir || 'ltr';
}
