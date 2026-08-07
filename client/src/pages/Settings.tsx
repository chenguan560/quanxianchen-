import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSettings, updateSettings } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { applyTheme, isTheme, type Theme } from '../theme';
import type { AppSettings } from '../types';
import './Settings.css';

export default function Settings() {
  const { t } = useTranslation();
  const { token } = useAuth();

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showKey, setShowKey] = useState(false);

  // —— 加载设置 ——
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    if (!token) {
      setError(t('settings.loginRequired'));
      // 登出/token 失效：清空已加载的设置，避免下方 {settings && <form>} 残留渲染
      // 上一个用户的敏感配置（API Key 脱敏值也不该继续展示）
      setSettings(null);
      setLoading(false);
      return;
    }

    getSettings(token)
      .then((data) => {
        if (!cancelled) {
          setSettings(data);
          // 以后端设置的主题为权威源，同步到 localStorage 与 data-theme，
          // 保证设置页、顶栏切换与刷新后的持久化三者一致。
          applyTheme(data.theme);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || t('settings.loadError'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [t, token]);

  // —— 通用输入变化 ——
  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    if (!settings) return;
    const el = e.target;
    const { name, type } = el;
    let value: string | number | boolean = el.value;

    if (type === 'number') {
      value = Number(el.value);
    } else if (type === 'checkbox') {
      value = (el as HTMLInputElement).checked;
    }

    setSettings({ ...settings, [name]: value });

    // 主题选择即预览：同步写入 localStorage 与 data-theme，
    // 顶栏状态与刷新后的持久化立即保持一致。
    if (name === 'theme' && isTheme(value)) {
      applyTheme(value);
    }
  };

  // —— 保存 ——
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      if (!token) throw new Error(t('settings.loginRequired'));
      const updated = await updateSettings(token, settings);
      setSettings(updated);
      // 兜底：以保存结果为准同步主题，确保保存后 localStorage 与 data-theme 立即更新
      if (isTheme(updated.theme)) applyTheme(updated.theme);
      setSuccess(t('settings.saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  };

  // —— 加载中 ——
  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
        <p>{t('settings.loading')}</p>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <h1 className="settings-title">{t('settings.title')}</h1>
      <p className="settings-subtitle">{t('settings.subtitle')}</p>

      {error && <div className="settings-message settings-error">{error}</div>}
      {success && <div className="settings-message settings-success">{success}</div>}

      {settings && (
        <form className="settings-form" onSubmit={handleSave}>
          <fieldset disabled={saving} className="settings-fieldset">
          {/* ===== OpenAI 配置 ===== */}
          <section className="settings-section">
            <h2 className="settings-section-title">{t('settings.sectionOpenai')}</h2>

            <label className="settings-label">
              <span>{t('settings.openaiApiKey')}</span>
              <div className="settings-key-row">
                <input
                  name="openaiApiKey"
                  type={showKey ? 'text' : 'password'}
                  value={settings.openaiApiKey}
                  onChange={handleChange}
                  className="settings-input"
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? t('settings.hide') : t('settings.show')}
                </button>
              </div>
            </label>

            <label className="settings-label">
              <span>{t('settings.openaiBaseUrl')}</span>
              <input
                name="openaiBaseUrl"
                type="text"
                value={settings.openaiBaseUrl}
                onChange={handleChange}
                className="settings-input"
              />
            </label>

            <label className="settings-label">
              <span>{t('settings.openaiModel')}</span>
              <select
                name="openaiModel"
                value={settings.openaiModel}
                onChange={handleChange}
                className="settings-input"
              >
                <option value="deepseek-chat">DeepSeek Chat</option>
                <option value="deepseek-reasoner">DeepSeek R1</option>
                <option value="gpt-4o">GPT-4o</option>
                <option value="gpt-4o-mini">GPT-4o Mini</option>
              </select>
            </label>

            <label className="settings-label">
              <span>{t('settings.openaiModelPro')}</span>
              <select
                name="openaiModelPro"
                value={settings.openaiModelPro}
                onChange={handleChange}
                className="settings-input"
              >
                <option value="deepseek-chat">DeepSeek Chat</option>
                <option value="deepseek-reasoner">DeepSeek R1</option>
                <option value="gpt-4o">GPT-4o</option>
                <option value="gpt-4o-mini">GPT-4o Mini</option>
              </select>
            </label>

            <label className="settings-label">
              <span>{t('settings.openaiMaxTokens')}</span>
              <input
                name="openaiMaxTokens"
                type="number"
                min={256}
                max={128000}
                step={1}
                value={settings.openaiMaxTokens}
                onChange={handleChange}
                className="settings-input"
              />
            </label>

            <label className="settings-label">
              <span>{t('settings.openaiTemperature')}</span>
              <div className="settings-range-row">
                <input
                  name="openaiTemperature"
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={settings.openaiTemperature}
                  onChange={handleChange}
                  className="settings-range"
                />
                <span className="settings-range-value">
                  {settings.openaiTemperature.toFixed(1)}
                </span>
              </div>
            </label>
          </section>

          {/* ===== 调试选项 ===== */}
          <section className="settings-section">
            <h2 className="settings-section-title">{t('settings.sectionDebug')}</h2>

            <label className="settings-label settings-label-checkbox">
              <input
                name="debugMode"
                type="checkbox"
                checked={settings.debugMode}
                onChange={handleChange}
              />
              <div className="settings-checkbox-content">
                <span>{t('settings.debugMode')}</span>
                <span className="settings-debug-desc">{t('settings.debugModeDesc')}</span>
              </div>
            </label>

            <label className="settings-label settings-label-checkbox">
              <input
                name="showPanelBorders"
                type="checkbox"
                checked={settings.showPanelBorders}
                onChange={handleChange}
              />
              <div className="settings-checkbox-content">
                <span>{t('settings.showPanelBorders')}</span>
                <span className="settings-debug-desc">{t('settings.showPanelBordersDesc')}</span>
              </div>
            </label>

            <label className="settings-label settings-label-checkbox">
              <input
                name="showGridOverlay"
                type="checkbox"
                checked={settings.showGridOverlay}
                onChange={handleChange}
              />
              <div className="settings-checkbox-content">
                <span>{t('settings.showGridOverlay')}</span>
                <span className="settings-debug-desc">{t('settings.showGridOverlayDesc')}</span>
              </div>
            </label>

            <label className="settings-label settings-label-checkbox">
              <input
                name="enablePerformanceMonitor"
                type="checkbox"
                checked={settings.enablePerformanceMonitor}
                onChange={handleChange}
              />
              <div className="settings-checkbox-content">
                <span>{t('settings.enablePerformanceMonitor')}</span>
                <span className="settings-debug-desc">{t('settings.enablePerformanceMonitorDesc')}</span>
              </div>
            </label>
          </section>

          {/* ===== 通用 ===== */}
          <section className="settings-section">
            <h2 className="settings-section-title">{t('settings.sectionGeneral')}</h2>

            <label className="settings-label">
              <span>{t('settings.theme')}</span>
              <select
                name="theme"
                value={settings.theme}
                onChange={handleChange}
                className="settings-input"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>

            <label className="settings-label settings-label-checkbox">
              <input
                name="autoSaveEnabled"
                type="checkbox"
                checked={settings.autoSaveEnabled}
                onChange={handleChange}
              />
              <span>{t('settings.autoSaveEnabled')}</span>
            </label>
          </section>

          {/* —— 操作 —— */}
          <div className="settings-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving ? t('settings.saving') : t('settings.save')}
            </button>
          </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
