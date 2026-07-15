import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { HardwareProject } from '../../types';
import CollapsibleSection from './CollapsibleSection';
import BOMPanel from '../BOMPanel';
import AlternativePartsPanel from '../AlternativePartsPanel';

interface BOMTabProps {
  project: HardwareProject;
}

export default function BOMTab({ project }: BOMTabProps) {
  const { t } = useTranslation();

  const bom = project.bom;
  const hasBOM = bom?.items && bom.items.length > 0;
  const hasAlternatives = !!(
    project.part?.alternativeComponents &&
    project.part.alternativeComponents.length > 0
  );

  const handleExportCSV = useCallback(() => {
    if (!bom?.items) return;
    const csv = [
      ['Component', 'Qty', 'Category', 'Price', 'Subtotal'].join(','),
      ...bom.items.map(
        item =>
          `"${item.name}",${item.quantity},"${item.category}",${item.price.toFixed(2)},${(item.price * item.quantity).toFixed(2)}`,
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bom-${project.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [bom, project.id]);

  if (!hasBOM && !hasAlternatives) {
    return (
      <div className="tab-empty-state">
        <div className="tab-empty-icon">🧩</div>
        <p>{t('bomTab.noData')}</p>
      </div>
    );
  }

  return (
    <div className="tab-content">
      {/* BOM Table */}
      {hasBOM && (
        <CollapsibleSection
          title={t('panel.bom')}
          defaultOpen
          actions={
            <div className="bom-tab-actions">
              <span className="bom-count">{bom.items.length} {t('overviewTab.items')}</span>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleExportCSV}
                title={t('bomTab.exportCSV')}
                type="button"
              >
                {t('bomTab.exportCSV')}
              </button>
            </div>
          }
        >
          <div className="bom-table-wrapper">
            <BOMPanel bom={bom} />
          </div>
        </CollapsibleSection>
      )}

      {/* Alternative Parts */}
      {hasAlternatives && (
        <CollapsibleSection title={t('panel.alternativeParts')} defaultOpen={false}>
          <AlternativePartsPanel
          part={project.part}
          bomItems={project.bom.items.map(i => ({ id: i.id, name: i.name }))}
        />
        </CollapsibleSection>
      )}
    </div>
  );
}
