import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { BOMItem, HardwareProject } from '../../types';
import CollapsibleSection from './CollapsibleSection';
import BOMPanel from '../BOMPanel';
import AlternativePartsPanel from '../AlternativePartsPanel';
import { IconEmoji } from '../icons/IconEmoji';
import { toCsv } from '../../utils/csv';

interface BOMTabProps {
  project: HardwareProject;
}

function categorize(item: BOMItem): 'electrical' | 'mechanical' | 'other' {
  const cat = item.category.toLowerCase();
  if (['resistor', 'capacitor', 'ic', 'diode', 'transistor', 'connector', 'led', 'sensor', 'inductor', 'transformer', 'relay', 'fuse', 'switch', 'battery', 'electrical'].some(k => cat.includes(k))) return 'electrical';
  if (['mechanical', 'enclosure', 'screw', 'nut', 'bolt', 'washer', 'bracket', 'mount', 'hinge', 'spring', 'bearing', 'gasket', 'hardware'].some(k => cat.includes(k))) return 'mechanical';
  return 'other';
}

function CostSummaryCard({ items }: { items: BOMItem[] }) {
  const { t } = useTranslation();
  const groups = useMemo(() => {
    const map: Record<string, { qty: number; cost: number }> = {
      electrical: { qty: 0, cost: 0 },
      mechanical: { qty: 0, cost: 0 },
      other: { qty: 0, cost: 0 },
    };
    for (const item of items) {
      const key = categorize(item);
      map[key].qty += item.quantity;
      map[key].cost += item.price * item.quantity;
    }
    return map;
  }, [items]);

  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const totalCost = items.reduce((s, i) => s + i.price * i.quantity, 0);

  const labels: Record<string, string> = {
    electrical: t('bomTab.electrical'),
    mechanical: t('bomTab.mechanical'),
    other: t('bomTab.other'),
  };

  return (
    <div className="cost-summary-card">
      {(['electrical', 'mechanical', 'other'] as const).map(key => (
        <div key={key} className={`cost-summary-item cost-summary-${key}`}>
          <span className="cost-summary-label">{labels[key]}</span>
          <span className="cost-summary-value">{groups[key].qty}x</span>
          <span className="cost-summary-price">${groups[key].cost.toFixed(2)}</span>
        </div>
      ))}
      <div className="cost-summary-divider" />
      <div className="cost-summary-item cost-summary-total">
        <span className="cost-summary-label">{t('bomTab.total')}</span>
        <span className="cost-summary-value">{totalQty}x</span>
        <span className="cost-summary-price">${totalCost.toFixed(2)}</span>
      </div>
    </div>
  );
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
    const rows: Array<Array<string | number>> = [
      ['Component', 'Qty', 'Category', 'Price', 'Subtotal'],
      ...bom.items.map(item => [
        item.name,
        item.quantity,
        item.category,
        item.price.toFixed(2),
        (item.price * item.quantity).toFixed(2),
      ]),
    ];

    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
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
        <div className="tab-empty-icon"><IconEmoji name="puzzle" /></div>
        <p>{t('bomTab.noData')}</p>
      </div>
    );
  }

  return (
    <div className="tab-content">
      {/* Cost Summary Card */}
      {hasBOM && <CostSummaryCard items={bom.items} />}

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
        <CollapsibleSection title={t('panel.alternativeParts')} defaultOpen>
          <AlternativePartsPanel
          part={project.part}
          bomItems={project.bom.items.map(i => ({ id: i.id, name: i.name }))}
        />
        </CollapsibleSection>
      )}
    </div>
  );
}
