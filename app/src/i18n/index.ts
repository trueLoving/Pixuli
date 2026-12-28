import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { detectNavigatorLocale } from './brandCopy';
import { enUS, zhCN } from './locales';

const resources = {
  'zh-CN': {
    translation: zhCN,
  },
  'en-US': {
    translation: enUS,
  },
};

/** 初始用 navigator；用户层 settings hydrate 后再 changeLanguage（不写 i18nextLng） */
i18n.use(initReactI18next).init({
  resources,
  lng: detectNavigatorLocale(),
  fallbackLng: 'zh-CN',
  debug: false,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
