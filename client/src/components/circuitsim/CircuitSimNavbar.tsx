// ============================================================
// CircuitSimNavbar — 电路仿真项目导航栏
// ============================================================

import { useTranslation } from 'react-i18next';
import type { CircuitSimTab } from '../../types';

interface CircuitSimNavbarProps {
  projectTitle: string;
  activeTab: CircuitSimTab;
  onTabChange: (tab: CircuitSimTab) => void;
  onToggleChat: () => void;
  onBack: () => void;
  tabCount: Record<CircuitSimTab, number>;
}

export default function CircuitSimNavbar({
  projectTitle,
  activeTab,
  onTabChange,
  onToggleChat,
  onBack,
  tabCount,
}: CircuitSimNavbarProps) {
  const { t } = useTranslation();

  const tabs: { key: CircuitSimTab; label: string }[] = [
    { key: 'info', label: t('circuitsim.navbar.tabInfo', '信息') },
    { key: 'schematic', label: t('circuitsim.navbar.tabSchematic', '原理图') },
    { key: 'components', label: t('circuitsim.navbar.tabComponents', '元件') },
    { key: 'analysis', label: t('circuitsim.navbar.tabAnalysis', '分析') },
    { key: 'netlist', label: t('circuitsim.navbar.tabNetlist', '网表') },
  ];

  return (
    <nav className="circuitsim-navbar">
      <div className="nav-left">
        <button className="btn-back-nav" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="back-arrow-icon">
            <path d="M10.5 3.5L6 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t('common.back', '返回').replace('← ', '')}
        </button>
        <button className="btn-ind nav-chat-toggle" onClick={onToggleChat} title={t('circuitsim.navbar.chatTitle', '切换聊天面板')}>
          {t('circuitsim.navbar.chat', '聊天')}
        </button>
        <div className="chip-icon">C</div>
        <span className="project-title">{projectTitle}</span>
      </div>

      <div className="circuitsim-tabs">
        {tabs.map(tab => (
          <button
            key={tab.key}
            className={`circuitsim-tab${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => onTabChange(tab.key)}
          >
            {tab.label}
            {tabCount[tab.key] > 0 && tab.key !== 'info' && (
              <span className="badge">{tabCount[tab.key]}</span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
