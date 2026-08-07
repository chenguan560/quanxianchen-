import { useTranslation } from 'react-i18next';
import type { IndustrialTab } from '../../types';

interface IndustrialNavbarProps {
  projectTitle: string;
  activeTab: IndustrialTab;
  onTabChange: (tab: IndustrialTab) => void;
  onToggleChat: () => void;
  onBack: () => void;
  onDownload?: () => void;
  onPublish?: () => void;
  onEnrichWiring?: () => void;
  enriching?: boolean;
  onPdfDownload?: () => void;
  onGenerateDoc?: () => void;
  onDelete?: () => void;
  tabCount: Record<IndustrialTab, number>;
}

export default function IndustrialNavbar({
  projectTitle,
  activeTab,
  onTabChange,
  onToggleChat,
  onBack,
  onDownload,
  onPublish,
  onEnrichWiring,
  enriching,
  onPdfDownload,
  onGenerateDoc,
  onDelete,
  tabCount,
}: IndustrialNavbarProps) {
  const { t } = useTranslation();

  const tabs: { key: IndustrialTab; label: string }[] = [
    { key: 'info', label: t('industrial.navbar.tabInfo') },
    { key: 'wiring', label: t('industrial.navbar.tabWiring') },
    { key: 'mech', label: t('industrial.navbar.tabMech') },
    { key: 'instructions', label: t('industrial.navbar.tabInstructions') },
    { key: 'parts', label: t('industrial.navbar.tabParts') },
  ];

  const showWiringAction = activeTab === 'wiring';
  const showDocActions = activeTab === 'instructions';

  return (
    <nav className="industrial-navbar">
      <div className="nav-left">
        <button className="btn-back-nav" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="back-arrow-icon">
            <path d="M10.5 3.5L6 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t('common.back').replace('← ', '')}
        </button>
        <button className="btn-ind nav-chat-toggle" onClick={onToggleChat} title={t('industrial.navbar.chatTitle')}>
          {t('industrial.navbar.chat')}
        </button>
        <div className="chip-icon">B</div>
        <span className="project-title">{projectTitle}</span>
        <span className="project-caret">⌄</span>
      </div>

      <div className="industrial-tabs">
        {tabs.map(tab => (
          <button
            key={tab.key}
            className={`industrial-tab${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => onTabChange(tab.key)}
          >
            {tab.label}
            {tabCount[tab.key] > 0 && tab.key !== 'info' && <span className="badge">{tabCount[tab.key]}</span>}
          </button>
        ))}
      </div>

      <div className="nav-right">
        {showWiringAction ? (
          <button className="btn-ind btn-ind-cyan" onClick={onEnrichWiring} disabled={enriching}>
            {enriching ? '…' : t('industrial.navbar.enrichWiring')}
          </button>
        ) : showDocActions ? (
          <>
            <button className="btn-ind btn-ind-primary" onClick={onPdfDownload}>{t('industrial.navbar.pdfDownload')}</button>
            <button className="btn-ind btn-ind-accent" onClick={onGenerateDoc}>{t('industrial.navbar.generateDoc')}</button>
          </>
        ) : (
          <>
            <button className="btn-ind btn-ind-primary" onClick={onDownload}>{t('industrial.navbar.download')}</button>
            <button className="btn-ind btn-ind-accent" onClick={onPublish}>{t('industrial.navbar.publish')}</button>
          </>
        )}
        {onDelete && (
          <button className="btn-ind btn-ind-danger" onClick={onDelete} title={t('industrial.navbar.deleteTitle') ?? 'Delete project'}>
            {t('common.delete') ?? '✕'}
          </button>
        )}
      </div>
    </nav>
  );
}
