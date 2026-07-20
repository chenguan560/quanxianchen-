import { useTranslation } from 'react-i18next';
import type { BOM } from '../types';

interface BOMPanelProps {
  bom: BOM;
}

function SupplierBadge({ url }: { url: string }) {
  let label = url.includes('mouser') ? 'Mouser' : url.includes('digikey') ? 'DigiKey' : url.includes('lcsc') ? 'LCSC' : url.includes('aliexpress') ? 'AliExpress' : url.includes('amazon') ? 'Amazon' : 'Link';
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="supplier-badge">
      {label}
    </a>
  );
}

function DatasheetLink({ urls }: { urls: string[] }) {
  if (!urls || urls.length === 0) return null;
  return (
    <div className="datasheet-links">
      {urls.map((url, i) => (
        <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="datasheet-link" title={url}>
          📄 {urls.length === 1 ? 'Datasheet' : `DS#${i + 1}`}
        </a>
      ))}
    </div>
  );
}

export default function BOMPanel({ bom }: BOMPanelProps) {
  const { t } = useTranslation();
  const hasDatasheet = bom.items.some(i => i.datasheetUrls && i.datasheetUrls.length > 0);
  const hasSuppliers = bom.items.some(i => i.purchaseLinks && i.purchaseLinks.length > 0);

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
              {hasSuppliers && <th>Supplier</th>}
              {hasDatasheet && <th>Datasheet</th>}
              <th style={{ textAlign: 'right' }}>{t('bom.price')}</th>
              <th style={{ textAlign: 'right' }}>{t('bom.subtotal')}</th>
            </tr>
          </thead>
          <tbody>
            {bom.items.map((item, idx) => (
              <tr key={item.id}>
                <td style={{ color: 'var(--color-text-secondary)' }}>{idx + 1}</td>
                <td>
                  <div className="bom-component-name">{item.name}</div>
                  {item.notes && (
                    <div className="bom-component-notes">{item.notes}</div>
                  )}
                </td>
                <td>{item.quantity}</td>
                <td>
                  <span className="bom-category-tag">{item.category}</span>
                </td>
                {hasSuppliers && (
                  <td>
                    {item.purchaseLinks && item.purchaseLinks.length > 0 ? (
                      <div className="supplier-list">
                        {item.purchaseLinks.map((url, i) => (
                          <SupplierBadge key={i} url={url} />
                        ))}
                      </div>
                    ) : (
                      <span className="bom-na">—</span>
                    )}
                  </td>
                )}
                {hasDatasheet && (
                  <td>
                    <DatasheetLink urls={item.datasheetUrls || []} />
                  </td>
                )}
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
