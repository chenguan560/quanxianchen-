import { useTranslation } from 'react-i18next';
import type { BOM } from '../types';

interface BOMPanelProps {
  bom: BOM;
}

export default function BOMPanel({ bom }: BOMPanelProps) {
  const { t } = useTranslation();

  return (
    <div className="panel">
      <div className="panel-header">{t('panel.bom')}</div>
      <div className="panel-body" style={{ padding: 0 }}>
        <table className="bom-table">
          <thead>
            <tr>
              <th>{t('bom.hash')}</th>
              <th>{t('bom.component')}</th>
              <th>{t('bom.qty')}</th>
              <th>{t('bom.category')}</th>
              <th style={{ textAlign: 'right' }}>{t('bom.price')}</th>
              <th style={{ textAlign: 'right' }}>{t('bom.subtotal')}</th>
            </tr>
          </thead>
          <tbody>
            {bom.items.map((item, idx) => (
              <tr key={item.id}>
                <td style={{ color: 'var(--color-text-secondary)' }}>{idx + 1}</td>
                <td>
                  <div>{item.name}</div>
                  {item.notes && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{item.notes}</div>
                  )}
                </td>
                <td>{item.quantity}</td>
                <td>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>{item.category}</span>
                </td>
                <td style={{ textAlign: 'right' }}>${item.price.toFixed(2)}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>
                  ${(item.price * item.quantity).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="bom-total">
          {t('bom.total')}: ${bom.totalCost.toFixed(2)}
        </div>
      </div>
    </div>
  );
}
