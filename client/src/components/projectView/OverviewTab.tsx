import { useTranslation } from 'react-i18next';
import type { HardwareProject } from '../../types';
import CollapsibleSection from './CollapsibleSection';
import { IconEmoji } from '../icons/IconEmoji';
import BOMTable from '../BOMTable';

interface OverviewTabProps {
  project: HardwareProject;
}

export default function OverviewTab({ project }: OverviewTabProps) {
  const { t } = useTranslation();

  const info = project.info;
  const bom = project.bom;
  const hasBOM = bom?.items && bom.items.length > 0;
  const hasFeatures = info?.features && info.features.length > 0;

  if (!info && !hasBOM) {
    return (
      <div className="tab-empty-state">
        <div className="tab-empty-icon"><IconEmoji name="clipboard" /></div>
        <p>{t('overviewTab.noData')}</p>
      </div>
    );
  }

  return (
    <div className="tab-content">
      {/* AI Summary */}
      {info?.summary && (
        <CollapsibleSection title={t('overviewTab.aiSummary')} defaultOpen>
          <div className="ai-summary-card">
            <div className="ai-summary-tag">{t('overviewTab.aiGenerated')}</div>
            <p className="ai-summary-text">{info.summary}</p>
          </div>
        </CollapsibleSection>
      )}

      {/* Key Features */}
      {hasFeatures && (
        <CollapsibleSection title={t('overviewTab.keyFeatures')} defaultOpen>
          <div className="features-grid">
            {info.features.map((feat, idx) => (
              <div key={idx} className="feature-chip">
                {feat}
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Metadata Badges */}
      <CollapsibleSection title={t('overviewTab.projectInfo')} defaultOpen={false}>
        <div className="meta-badges">
          {info?.complexity && (
            <span
              className={`badge badge-complexity badge-${info.complexity}`}
              title={t('overviewTab.complexity')}
            >
              {t(`overviewTab.complexityLevel.${info.complexity}`)}
            </span>
          )}

          <span className="badge badge-version" title={t('overviewTab.version')}>
            {t('overviewTab.versionLabel', {
              label: project.versions[project.currentVersionIndex]?.versionLabel || 'v1.0',
            })}
          </span>
          <span className="badge badge-date" title={t('overviewTab.createdAt')}>
            {new Date(project.createdAt).toLocaleDateString()}
          </span>
        </div>
      </CollapsibleSection>

      {/* BOM Table */}
      {hasBOM && (
        <CollapsibleSection
          title={t('overviewTab.bomPreview')}
          defaultOpen
          actions={
            <span className="bom-count">{bom.items.length} {t('overviewTab.items')}</span>
          }
        >
          <div className="bom-table-wrapper">
            <BOMTable bom={bom} />
          </div>
        </CollapsibleSection>
      )}
    </div>
  );
}
