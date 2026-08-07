import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { generateProject, listProjects } from '../api';
import type { HardwareProject } from '../types';
import { IconEmoji } from '../components/icons/IconEmoji';

const MODE_OPTIONS = ['轻量版', '标准版', '专业版'] as const;
const MODE_LABEL_MAP: Record<string, string> = {
  '轻量版': 'industrial.chat.modeLight',
  '标准版': 'industrial.chat.modeStandard',
  '专业版': 'industrial.chat.modePro',
};
const NAV_ITEMS = [
  { labelKey: 'sidebar.home', path: '/' },
  { labelKey: 'sidebar.projects', path: '/projects' },
  { labelKey: 'sidebar.settings', path: '/settings' },
] as const;

export default function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<(Pick<HardwareProject, 'id' | 'title' | 'createdAt'> & { versionCount?: number; currentVersionLabel?: string })[]>([]);
  const [promptValue, setPromptValue] = useState('');
  const [selectedMode, setSelectedMode] = useState<(typeof MODE_OPTIONS)[number]>('轻量版');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 用户信息 — 从 localStorage 读取（useState 惰性初始化：只解析一次，
  // 避免每次渲染重复 JSON.parse；同时做结构校验防脏数据）
  const [userData] = useState<{ name?: unknown; email?: unknown; avatar?: unknown } | null>(() => {
    try {
      const raw = localStorage.getItem('hardwareforge-user');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch {
      return null;
    }
  });
  const userName = typeof userData?.name === 'string' && userData.name ? userData.name : 'Guest';
  const userEmail = typeof userData?.email === 'string' && userData.email ? userData.email : 'guest@hardwareforge.io';
  const userAvatar = typeof userData?.avatar === 'string' ? userData.avatar : '';
  const userInitial = userName.charAt(0).toUpperCase();

  const autoResize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxH = 240;
    el.style.height = `${Math.min(el.scrollHeight, maxH)}px`;
    if (el.scrollHeight > maxH) {
      el.style.overflowY = 'auto';
    } else {
      el.style.overflowY = 'hidden';
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const projects = await listProjects();
      setHistory(projects);
    } catch (err) {
      console.warn('Failed to load project history:', err);
    }
  };

  const handleGenerate = async (prompt: string) => {
    setLoading(true);
    setError('');
    try {
      const project = await generateProject(prompt);
      await loadHistory();
      navigate(`/industrial/${project.id}`);
    } catch (err: any) {
      setError(err.message || t('home.generateError'));
    } finally {
      setLoading(false);
    }
  };

  const handleExampleClick = useCallback((ex: string) => {
    setPromptValue(ex);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptValue.trim() || loading) return;
    await handleGenerate(promptValue.trim());
  };

  return (
    <div className="conversation-home">
      <aside className="conversation-sidebar">
        <button className="conversation-brand" onClick={() => navigate('/')}>
          <svg className="conversation-brand-icon" viewBox="0 0 28 28" fill="none">
            <rect x="2" y="2" width="24" height="24" rx="4" fill="#3b82f6" />
            <text x="14" y="19" fontSize="16" fill="white" textAnchor="middle" fontWeight="bold" fontFamily="monospace">H</text>
          </svg>
          <span>HardwareForge</span>
        </button>

        <div className="conversation-profile">
          <div className="conversation-avatar">
            {userAvatar ? <img src={userAvatar} alt={userName} /> : userInitial}
          </div>
          <div>
            <div className="conversation-profile-name">{userName}</div>
            <div className="conversation-profile-email">{userEmail}</div>
          </div>
        </div>

        <nav className="conversation-nav">
          {NAV_ITEMS.map(({ labelKey, path }) => (
            <button
              key={path}
              className={`conversation-nav-item${location.pathname === path ? ' active' : ''}`}
              onClick={() => navigate(path)}
              aria-current={location.pathname === path ? 'page' : undefined}
            >
              {t(labelKey)}
            </button>
          ))}
        </nav>

        <div className="conversation-history">
          <div className="conversation-history-title">
            <span>{t('sidebar.recent')}</span>
            {history.length > 0 && (
              <span style={{ fontSize: '0.65rem', fontWeight: 400, opacity: 0.6 }}>{history.length}</span>
            )}
          </div>
          {history.length === 0 ? (
            <div className="conversation-history-empty">{t('home.noProjects')}</div>
          ) : (
            history.slice(0, 6).map((p) => {
              /* Pick a thumb emoji based on the label */
              let thumbEmoji = <IconEmoji name="document" />;
              let thumbClass = '';
              if (p.currentVersionLabel) {
                if (p.currentVersionLabel.includes('轻量')) {
                  thumbEmoji = <IconEmoji name="bolt" />;
                  thumbClass = 'conversation-history-thumb--light';
                } else if (p.currentVersionLabel.includes('标准')) {
                  thumbEmoji = <IconEmoji name="wrench" />;
                  thumbClass = 'conversation-history-thumb--standard';
                } else if (p.currentVersionLabel.includes('专业')) {
                  thumbEmoji = <IconEmoji name="rocket" />;
                  thumbClass = 'conversation-history-thumb--pro';
                }
              }
              return (
                <button
                  key={p.id}
                  className="conversation-history-item"
                  onClick={() => navigate(`/industrial/${p.id}`)}
                >
                  <div className={`conversation-history-thumb ${thumbClass}`}>
                    {thumbEmoji}
                  </div>
                  <div className="conversation-history-meta">
                    <div className="conversation-history-name">{p.title}</div>
                    <div className="conversation-history-sub">
                      {new Date(p.createdAt).toLocaleDateString()}
                      {p.versionCount != null && (
                        <span className="conversation-history-version-badge">{p.versionCount} v</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
          {history.length > 6 && (
            <button
              className="conversation-history-more"
              onClick={() => navigate('/projects')}
            >
              查看全部项目 →
            </button>
          )}
        </div>
      </aside>

      <section className="conversation-hero">
        <div className="conversation-hero-inner">
          <div className="conversation-kicker">{t('home.tagline')}</div>

          <form className="conversation-compose" onSubmit={handleSubmit}>
            <textarea
              ref={textareaRef}
              className="conversation-compose-input"
              placeholder={t('home.placeholder')}
              value={promptValue}
              onInput={(e) => {
                autoResize();
                setPromptValue(e.currentTarget.value);
              }}
              disabled={loading}
            />
            <div className="conversation-compose-footer">
              <div className="conversation-compose-hint">{t('home.needIdea')}</div>
              <div className="conversation-compose-actions">
                <select
                  className="conversation-mode-select"
                  value={selectedMode}
                  onChange={(e) => setSelectedMode(e.target.value as (typeof MODE_OPTIONS)[number])}
                  disabled={loading}
                >
                  {MODE_OPTIONS.map((mode) => (
                    <option key={mode} value={mode}>
                      {t(MODE_LABEL_MAP[mode])}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="conversation-send"
                  disabled={!promptValue.trim() || loading}
                  aria-label={t('home.send')}
                >
                  {loading ? <span className="spinner-small" /> : '➜'}
                </button>
              </div>
            </div>
          </form>

          <div className="examples-section conversation-examples">
            <p className="examples-label">{t('home.tryExample')}</p>
            <div className="examples-list">
              {[0, 1, 2].map(i => {
                const ex = t(`home.examples.${i}`);
                return (
                  <button
                    key={i}
                    className="btn btn-secondary example-btn"
                    onClick={() => handleExampleClick(ex)}
                    type="button"
                  >
                    {ex}
                  </button>
                );
              })}
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}
        </div>
      </section>
    </div>
  );
}
