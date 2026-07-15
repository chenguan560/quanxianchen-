import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';

const LANG_OPTIONS: { code: string; label: string }[] = [
  { code: 'zh-CN', label: '中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
];

function getInitialTheme(): 'dark' | 'light' {
  const saved = localStorage.getItem('hardwareforge-theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('hardwareforge-theme', theme);
}

export default function Header() {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const { isAuthenticated, user, logout } = useAuth();

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleLangChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = e.target.value;
    i18n.changeLanguage(next);
    localStorage.setItem('hardwareforge-lang', next);
  };

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <header className="header">
      <Link to="/" className="header-logo">
        <svg viewBox="0 0 28 28" fill="none">
          <rect x="2" y="2" width="24" height="24" rx="4" fill="#3b82f6" />
          <text x="14" y="19" fontSize="16" fill="white" textAnchor="middle" fontWeight="bold" fontFamily="monospace">H</text>
        </svg>
        HardwareForge
      </Link>
      <nav className="header-nav">
        <Link to="/">{t('header.home')}</Link>
        <Link to="/settings">{t('header.settings')}</Link>
        <button
          className="btn-theme"
          onClick={toggleTheme}
          title={theme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
          aria-label={theme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <select
          className="lang-select"
          value={i18n.language}
          onChange={handleLangChange}
          aria-label={t('header.languageSwitch')}
        >
          {LANG_OPTIONS.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>

        {isAuthenticated && user ? (
          <div className="header-user">
            {user.avatar && <img src={user.avatar} alt="" className="header-avatar" />}
            <span className="header-username">{user.username}</span>
            <button className="btn-logout" onClick={logout}>
              退出
            </button>
          </div>
        ) : (
          <Link to="/login" className="btn-login">登录</Link>
        )}
      </nav>
    </header>
  );
}
