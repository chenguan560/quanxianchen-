import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import zhCN from './locales/zh-CN.json';
import en from './locales/en.json';
import enUS from './locales/en-US.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import nl from './locales/nl.json';

/** 安全读取 localStorage（隐私模式/禁用存储时 getItem 可能抛 SecurityError） */
function safeReadLang(): string {
  try {
    return localStorage.getItem('hardwareforge-lang') || 'zh-CN';
  } catch {
    return 'zh-CN';
  }
}

const savedLang = safeReadLang();

i18n.use(initReactI18next).init({
  resources: {
    'zh-CN': { translation: zhCN },
    'en': { translation: en },
    'en-US': { translation: enUS },
    'ja': { translation: ja },
    'ko': { translation: ko },
    'nl': { translation: nl },
  },
  lng: savedLang,
  fallbackLng: 'zh-CN',
  interpolation: {
    escapeValue: false,
  },
});

// 同步 <html lang> 属性以提高可访问性
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});
document.documentElement.lang = savedLang;

export default i18n;
