import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type TabId = 'overview' | 'development' | 'firmware' | 'bom-parts' | 'version-export';

interface TabDefinition {
  id: TabId;
  labelKey: string;
  icon: ReactNode;
}

const ICONS: Record<TabId, string> = {
  overview: '📋',
  development: '⚡',
  firmware: '📟',
  'bom-parts': '🧩',
  'version-export': '🔄',
};

interface ProjectTabBarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  tabs: TabId[];
}

export default function ProjectTabBar({ activeTab, onTabChange, tabs }: ProjectTabBarProps) {
  const { t } = useTranslation();

  const allTabs: TabDefinition[] = [
    { id: 'overview', labelKey: 'projectTab.overview', icon: ICONS.overview },
    { id: 'development', labelKey: 'projectTab.development', icon: ICONS.development },
    { id: 'firmware', labelKey: 'projectTab.firmware', icon: ICONS.firmware },
    { id: 'bom-parts', labelKey: 'projectTab.bomParts', icon: ICONS['bom-parts'] },
    { id: 'version-export', labelKey: 'projectTab.versionExport', icon: ICONS['version-export'] },
  ];

  const visibleTabs = allTabs.filter(tab => tabs.includes(tab.id));

  return (
    <nav className="project-tab-bar" role="tablist" aria-label={t('projectTab.ariaLabel')}>
      {visibleTabs.map(tab => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          className={`project-tab ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onTabChange(tab.id)}
          title={t(tab.labelKey)}
          type="button"
        >
          <span className="project-tab-icon">{tab.icon}</span>
          <span className="project-tab-label">{t(tab.labelKey)}</span>
        </button>
      ))}
    </nav>
  );
}
