import { useTranslation } from 'react-i18next';
import type { Part } from '../types';
import SafeImage from './SafeImage';
import { safeExternalUrl } from '../utils/safeUrl';

// 各平台图片防盗链 Referer 白名单（proxyImage 附加 ref 后由服务端代理请求）
const SOURCE_REFS: Record<string, string> = {
  amazon: 'https://www.amazon.com',
  ebay: 'https://www.ebay.com',
  lcsc: 'https://www.lcsc.com',
};

interface PartPanelProps {
  part: Part;
  bomItems: { id: string; name: string }[];
}

export default function PartPanel({ part, bomItems }: PartPanelProps) {
  const { t } = useTranslation();

  const hasAlternatives = part.alternativeComponents && part.alternativeComponents.length > 0;
  const hasSources = part.sources && part.sources.length > 0;

  if (!hasAlternatives && !hasSources) {
    return (
      <div className="panel">
        <div className="panel-header">{t('panel.alternativeParts')}</div>
        <div className="panel-body">
          <p style={{ color: 'var(--color-text-secondary)' }}>{t('part.noAlternatives')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="panel-header">{t('panel.alternativeParts')}</div>
      <div className="panel-body">
        {hasAlternatives &&
          part.alternativeComponents.map((group, gi) => {
            const origItem = bomItems.find(i => i.id === group.forComponent);
            return (
              <div key={gi} className="alternative-group">
                <div className="alternative-for">
                  {t('part.alternativesFor')} {origItem?.name || group.forComponent}
                </div>
                {group.alternatives.map((alt, ai) => (
                  <div key={ai} className="alternative-item" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <SafeImage src={alt.imageUrl} alt={alt.name} size={32} proxyOptions={{ w: 96 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="alternative-name">{alt.name}</div>
                      <div className="alternative-notes">{alt.notes}</div>
                    </div>
                    <div className="alternative-price">${alt.price.toFixed(2)}</div>
                  </div>
                ))}
              </div>
            );
          })}

        {hasSources && (
          <div className="alternative-group">
            <div className="alternative-for">{t('panel.componentSources', '零部件数据源')}</div>
            {part.sources!.map((source, si) => (
              <div key={si} className="alternative-item" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <SafeImage
                  src={source.imageUrl}
                  alt={source.title}
                  size={40}
                  proxyOptions={{ w: 128, ref: SOURCE_REFS[source.platform] }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="alternative-name">{source.title}</div>
                  <div className="alternative-notes">
                    <span className="source-platform">{source.platform}</span>
                    {source.brand && <span> | {source.brand}</span>}
                    {source.sku && <span> | SKU: {source.sku}</span>}
                    {source.inStock ? (
                      <span> | ✓ {t('part.inStock', '有货')}</span>
                    ) : (
                      <span> | ✗ {t('part.outOfStock', '无货')}</span>
                    )}
                  </div>
                  {source.specs && Object.keys(source.specs).length > 0 && (
                    <div className="alternative-notes">
                      {Object.entries(source.specs).map(([key, val]) => (
                        <span key={key}>
                          {key}: {val}{' '}
                        </span>
                      ))}
                    </div>
                  )}
                  {(source.rating != null || source.reviewCount != null) && (
                    <div className="alternative-notes">
                      {source.rating != null && <span>{t('part.rating', '评分')}: {source.rating}/5</span>}
                      {source.reviewCount != null && <span> ({source.reviewCount} {t('part.reviews', '评价')})</span>}
                    </div>
                  )}
                  {source.moq != null && (
                    <div className="alternative-notes">{t('part.moq', 'MOQ')}: {source.moq}</div>
                  )}
                  <div className="alternative-notes">
                    {t('part.category', '分类')}: {source.category}
                  </div>
                </div>
                <div className="alternative-price">
                  {source.currency}{source.price.toFixed(2)}
                  <br />
                  {(() => {
                    const safeUrl = safeExternalUrl(source.url);
                    if (!safeUrl) return null;
                    return (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '0.8em' }}
                      >
                        {t('panel.viewSource', '查看')}
                      </a>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
