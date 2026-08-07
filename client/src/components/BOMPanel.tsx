import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { BOM, BOMItem, PriceSource } from '../types';
import { DocumentIcon } from './icons';
import SafeImage from './SafeImage';
import { safeExternalUrl } from '../utils/safeUrl';

interface BOMPanelProps {
  bom: BOM;
}

function SupplierBadge({ url }: { url: string }) {
  const safeUrl = safeExternalUrl(url);
  if (!safeUrl) return null;
  let label = safeUrl.includes('mouser') ? 'Mouser' : safeUrl.includes('digikey') ? 'DigiKey' : safeUrl.includes('lcsc') ? 'LCSC' : safeUrl.includes('aliexpress') ? 'AliExpress' : safeUrl.includes('amazon') ? 'Amazon' : 'Link';
  return (
    <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="supplier-badge">
      {label}
    </a>
  );
}

function DatasheetLink({ urls }: { urls: string[] }) {
  if (!urls || urls.length === 0) return null;
  const safeUrls = urls.map(u => safeExternalUrl(u)).filter(Boolean);
  if (safeUrls.length === 0) return null;
  return (
    <div className="datasheet-links">
      {safeUrls.map((url, i) => (
        <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="datasheet-link" title={url}>
          <DocumentIcon size={14} /> {safeUrls.length === 1 ? 'Datasheet' : `DS#${i + 1}`}
        </a>
      ))}
    </div>
  );
}

function PriceSourcePopover({ sources }: { sources: PriceSource[] }) {
  const [open, setOpen] = useState(false);
  const safeSources = sources.filter(s => safeExternalUrl(s.url));
  if (safeSources.length === 0) return null;
  return (
    <div className="price-source-wrapper" onClick={() => setOpen(v => !v)}>
      <span className="price-source-trigger">
        {safeSources.length} source{safeSources.length > 1 ? 's' : ''} ▾
      </span>
      {open && (
        <div className="price-source-popover">
          {safeSources.map((s, i) => (
            <a key={i} href={safeExternalUrl(s.url)} target="_blank" rel="noopener noreferrer" className="price-source-item">
              <span className="ps-supplier">{s.supplier}</span>
              <span className="ps-partno">{s.partNumber}</span>
              <span className="ps-price">{s.currency} {s.price.toFixed(2)}</span>
              <span className="ps-stock">{s.inStock ? '✓ In Stock' : '✗ Out of Stock'}</span>
              <span className="ps-moq">MOQ: {s.moq}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

type SortKey = 'name' | 'quantity' | 'category' | 'price' | 'subtotal';
type SortDir = 'asc' | 'desc';

export default function BOMPanel({ bom }: BOMPanelProps) {
  const { t } = useTranslation();
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const hasImages = bom.items.some(i => !!i.imageUrl);
  const hasDatasheet = bom.items.some(i => i.datasheetUrls && i.datasheetUrls.length > 0);
  const hasSuppliers = bom.items.some(i => i.purchaseLinks && i.purchaseLinks.length > 0);
  const hasPriceSources = bom.items.some(i => i.priceSources && i.priceSources.length > 0);
  const hasModel3d = bom.items.some(i => !!i.model3dUrl);

  const sortedItems = useMemo(() => {
    if (!sortKey) return bom.items;
    const sorted = [...bom.items].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':      cmp = a.name.localeCompare(b.name); break;
        case 'quantity':  cmp = a.quantity - b.quantity; break;
        case 'category':  cmp = a.category.localeCompare(b.category); break;
        case 'price':     cmp = a.price - b.price; break;
        case 'subtotal':  cmp = (a.price * a.quantity) - (b.price * b.quantity); break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [bom.items, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const sortArrow = (key: SortKey) => {
    if (sortKey !== key) return ' ⇅';
    return sortDir === 'asc' ? ' ▲' : ' ▼';
  };

  return (
    <div className="panel">
      <div className="panel-header">{t('panel.bom')}</div>
      <div className="panel-body" style={{ padding: 0 }}>
        <table className="bom-table">
          <thead>
            <tr>
              <th style={{ width: 50 }}>#</th>
              <th className="bom-th-sortable" onClick={() => toggleSort('name')}>
                {t('bom.component')}<span className="bom-sort-arrow">{sortArrow('name')}</span>
              </th>
              {hasImages && <th style={{ width: 60 }}>Img</th>}
              <th className="bom-th-sortable" onClick={() => toggleSort('quantity')}>
                {t('bom.qty')}<span className="bom-sort-arrow">{sortArrow('quantity')}</span>
              </th>
              <th className="bom-th-sortable" onClick={() => toggleSort('category')}>
                {t('bom.category')}<span className="bom-sort-arrow">{sortArrow('category')}</span>
              </th>
              {hasSuppliers && <th>Supplier</th>}
              {hasPriceSources && <th>Price Sources</th>}
              {hasDatasheet && <th>Datasheet</th>}
              {hasModel3d && <th style={{ width: 44 }}>3D</th>}
              <th className="bom-th-sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort('price')}>
                {t('bom.price')}<span className="bom-sort-arrow">{sortArrow('price')}</span>
              </th>
              <th className="bom-th-sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort('subtotal')}>
                {t('bom.subtotal')}<span className="bom-sort-arrow">{sortArrow('subtotal')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedItems.length === 0 ? (
              <tr><td colSpan={99} style={{ textAlign: 'center', padding: 24, color: 'var(--color-text-secondary)' }}>—</td></tr>
            ) : sortedItems.map((item, idx) => (
              <tr key={item.id}>
                <td style={{ color: 'var(--color-text-secondary)' }}>{idx + 1}</td>
                <td>
                  <div className="bom-component-name">{item.name}</div>
                  {item.notes && (
                    <div className="bom-component-notes">{item.notes}</div>
                  )}
                </td>
                {hasImages && (
                  <td>
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.name}
                      size={48}
                      className="bom-thumb bom-thumb--loaded"
                      fallback={<span className="bom-na">—</span>}
                    />
                  </td>
                )}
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
                {hasPriceSources && (
                  <td>
                    <PriceSourcePopover sources={item.priceSources || []} />
                  </td>
                )}
                {hasDatasheet && (
                  <td>
                    <DatasheetLink urls={item.datasheetUrls || []} />
                  </td>
                )}
                {hasModel3d && (
                  <td style={{ textAlign: 'center' }}>
                    {(() => {
                      const model3d = item.model3dUrl ? safeExternalUrl(item.model3dUrl) : '';
                      if (!model3d) return <span className="bom-na">—</span>;
                      return (
                        <a href={model3d} target="_blank" rel="noopener noreferrer" className="bom-model3d-link" title="3D Model">
                          🧊
                        </a>
                      );
                    })()}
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
