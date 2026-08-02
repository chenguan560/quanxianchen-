// ============================================================
// 主题统一入口 —— Header 顶栏切换与设置页共用同一份逻辑
// 避免"双源割裂"：localStorage 键、data-theme 属性写入、初始化
// 逻辑只在这里定义一份。
// ============================================================

export type Theme = 'dark' | 'light';

export const THEME_KEY = 'hardwareforge-theme';

export function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light';
}

/** 初始化主题：优先 localStorage，其次跟随系统偏好 */
export function getInitialTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  if (isTheme(saved)) return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** 应用主题：写 data-theme 属性 + localStorage，保证刷新后持久化 */
export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}
