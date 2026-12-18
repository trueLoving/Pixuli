import enBrand from './locales/en-US/brand.json';
import zhBrand from './locales/zh-CN/brand.json';

export type BrandLocale = 'zh-CN' | 'en-US';
export type BrandCopy = (typeof zhBrand)['brand'];

const brands: Record<BrandLocale, BrandCopy> = {
  'zh-CN': zhBrand.brand,
  'en-US': enBrand.brand,
};

/** 用户层 settings hydrate 后覆盖；loading 文案优先用此值 */
let bootLocaleOverride: BrandLocale | null = null;

export function setBootLocale(locale: BrandLocale): void {
  bootLocaleOverride = locale;
}

/** 仅按系统 / navigator 探测（不读旧 i18nextLng） */
export function detectNavigatorLocale(): BrandLocale {
  const nav = typeof navigator !== 'undefined' ? navigator.language : '';
  if (nav.toLowerCase().startsWith('en')) return 'en-US';
  return 'zh-CN';
}

/** React 挂载前解析语言 */
export function resolveBootLocale(): BrandLocale {
  if (bootLocaleOverride) return bootLocaleOverride;
  return detectNavigatorLocale();
}

export function getBrandCopy(locale?: BrandLocale): BrandCopy {
  return brands[locale ?? resolveBootLocale()];
}

/** Electron 主进程：按系统 locale 选品牌文案 */
export function getBrandCopyForElectronLocale(
  electronLocale: string,
): BrandCopy {
  return electronLocale.toLowerCase().startsWith('zh')
    ? brands['zh-CN']
    : brands['en-US'];
}
