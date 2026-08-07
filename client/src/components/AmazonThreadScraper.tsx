import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { searchAmazonThreads } from '../api';
import type { AmazonThreadResult } from '../types';
import { proxyImage } from '../utils/imageProxy';
import { safeExternalUrl } from '../utils/safeUrl';

interface AmazonThreadScraperProps {
  onAddToBom?: (item: AmazonThreadResult) => void;
  existingAsins?: Set<string>;
}

export default function AmazonThreadScraper({ onAddToBom, existingAsins }: AmazonThreadScraperProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AmazonThreadResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async () => {
    const trimmed = query.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    try {
      const data = await searchAmazonThreads(trimmed, 20);
      setResults(data.results ?? []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Search failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [query]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  }, [handleSearch]);

  const addedCount = existingAsins?.size ?? 0;

  return (
    <div className="amazon-scraper">
      <div className="amazon-scraper__header">
        <div className="amazon-scraper__title-row">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
            <path d="M11 8v6" />
            <path d="M8 11h6" />
          </svg>
          <span>{t('amazonScraper.title', 'Amazon Parts Search')}</span>
          {addedCount > 0 && (
            <span className="amazon-scraper__badge">{t('amazonScraper.added', '{{count}} added', { count: addedCount })}</span>
          )}
        </div>
      </div>

      <div className="amazon-scraper__search">
        <input
          className="amazon-scraper__input"
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('amazonScraper.searchPlaceholder', 'Search parts on Amazon...')}
          disabled={loading}
        />
        <button
          className="amazon-scraper__btn"
          onClick={handleSearch}
          disabled={loading || !query.trim()}
        >
          {loading ? (
            <span className="amazon-scraper__spinner" />
          ) : (
            t('amazonScraper.search', 'Search')
          )}
        </button>
      </div>

      {error && (
        <div className="amazon-scraper__error">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      {results.length > 0 && (
        <div className="amazon-scraper__results">
          {results.map((item, idx) => {
            const alreadyAdded = item.asin ? existingAsins?.has(item.asin) : false;
            return (
              <div key={item.asin} className={`amazon-scraper__item${alreadyAdded ? ' amazon-scraper__item--added' : ''}`}>
                {item.imageUrl && (
                  <img
                    className="amazon-scraper__item-img"
                    src={proxyImage(item.imageUrl)}
                    alt={item.title}
                    loading="lazy"
                  />
                )}
                <div className="amazon-scraper__item-info">
                  {(() => {
                    const safeUrl = safeExternalUrl(item.url);
                    if (!safeUrl) {
                      return <span className="amazon-scraper__item-title">{item.title}</span>;
                    }
                    return (
                      <a
                        className="amazon-scraper__item-title"
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {item.title}
                      </a>
                    );
                  })()}
                  <div className="amazon-scraper__item-meta">
                    <span className="amazon-scraper__item-price">
                      {item.price ?? t('amazonScraper.priceUnknown', 'Price unknown')}
                    </span>
                    {item.rating != null && (
                      <span className="amazon-scraper__item-rating">
                        {'★'.repeat(Math.round(item.rating))}{'☆'.repeat(5 - Math.round(item.rating))}
                        {' '}
                        {item.reviewCount != null && `(${item.reviewCount})`}
                      </span>
                    )}
                  </div>
                  {item.brand && (
                    <div className="amazon-scraper__item-seller">
                      {t('amazonScraper.seller', 'Sold by')}: {item.brand}
                    </div>
                  )}
                </div>
                <div className="amazon-scraper__item-actions">
                  {alreadyAdded ? (
                    <span className="amazon-scraper__added-label">
                      {t('amazonScraper.added', 'Added')}
                    </span>
                  ) : (
                    <button
                      className="amazon-scraper__add-btn"
                      onClick={() => onAddToBom?.(item)}
                      title={t('amazonScraper.addToBom', 'Add to BOM')}
                    >
                      {t('amazonScraper.add', 'Add')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && results.length === 0 && !error && (
        <div className="amazon-scraper__empty">
          {t('amazonScraper.empty', 'Search for parts to see Amazon results here.')}
        </div>
      )}

      <style>{`
        .amazon-scraper {
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          background: var(--surface);
          overflow: hidden;
        }
        .amazon-scraper__header {
          padding: 12px 16px;
          border-bottom: 1px solid var(--border);
          background: var(--surface-elevated);
        }
        .amazon-scraper__title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.9rem;
          font-weight: 600;
          color: var(--text-primary);
        }
        .amazon-scraper__badge {
          margin-left: auto;
          font-size: 0.75rem;
          font-weight: 500;
          color: var(--color-teal-500);
          background: color-mix(in srgb, var(--color-teal-500) 12%, transparent);
          padding: 2px 8px;
          border-radius: var(--radius-full);
        }
        .amazon-scraper__search {
          display: flex;
          gap: 8px;
          padding: 12px 16px;
          border-bottom: 1px solid var(--border);
        }
        .amazon-scraper__input {
          flex: 1;
          padding: 8px 12px;
          font-size: 0.85rem;
          font-family: var(--font-sans);
          color: var(--text-primary);
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          outline: none;
          transition: border-color var(--transition-fast);
        }
        .amazon-scraper__input:focus {
          border-color: var(--color-blue-500);
        }
        .amazon-scraper__input:disabled {
          opacity: 0.6;
        }
        .amazon-scraper__btn {
          flex-shrink: 0;
          padding: 8px 16px;
          font-size: 0.85rem;
          font-weight: 500;
          font-family: var(--font-sans);
          color: #fff;
          background: var(--color-blue-600);
          border: none;
          border-radius: var(--radius-md);
          cursor: pointer;
          transition: background var(--transition-fast), opacity var(--transition-fast);
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 72px;
          justify-content: center;
        }
        .amazon-scraper__btn:hover:not(:disabled) {
          background: var(--color-blue-700);
        }
        .amazon-scraper__btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .amazon-scraper__spinner {
          display: inline-block;
          width: 14px;
          height: 14px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: #fff;
          border-radius: 50%;
          animation: amazon-scraper-spin 0.6s linear infinite;
        }
        @keyframes amazon-scraper-spin {
          to { transform: rotate(360deg); }
        }
        .amazon-scraper__error {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 16px;
          font-size: 0.82rem;
          color: var(--color-error);
          background: color-mix(in srgb, var(--color-error) 8%, transparent);
          border-bottom: 1px solid var(--border);
        }
        .amazon-scraper__results {
          max-height: 420px;
          overflow-y: auto;
          padding: 8px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .amazon-scraper__item {
          display: flex;
          gap: 12px;
          align-items: flex-start;
          padding: 10px 12px;
          border-radius: var(--radius-md);
          transition: background var(--transition-fast);
          border: 1px solid transparent;
        }
        .amazon-scraper__item:hover {
          background: var(--surface-hover);
          border-color: var(--border);
        }
        .amazon-scraper__item--added {
          opacity: 0.65;
          background: color-mix(in srgb, var(--color-teal-500) 4%, transparent);
          border-color: color-mix(in srgb, var(--color-teal-500) 16%, transparent);
        }
        .amazon-scraper__item-img {
          width: 56px;
          height: 56px;
          object-fit: contain;
          border-radius: var(--radius-sm);
          background: var(--bg);
          flex-shrink: 0;
          border: 1px solid var(--border);
        }
        .amazon-scraper__item-info {
          flex: 1;
          min-width: 0;
        }
        .amazon-scraper__item-title {
          display: block;
          font-size: 0.82rem;
          font-weight: 500;
          color: var(--text-primary);
          text-decoration: none;
          line-height: 1.4;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .amazon-scraper__item-title:hover {
          color: var(--color-blue-500);
        }
        .amazon-scraper__item-meta {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-top: 4px;
          font-size: 0.8rem;
        }
        .amazon-scraper__item-price {
          font-weight: 600;
          color: var(--color-success);
        }
        .amazon-scraper__item-rating {
          color: var(--color-warning);
          font-size: 0.75rem;
        }
        .amazon-scraper__item-seller {
          font-size: 0.75rem;
          color: var(--text-muted);
          margin-top: 2px;
        }
        .amazon-scraper__item-actions {
          flex-shrink: 0;
          display: flex;
          align-items: center;
        }
        .amazon-scraper__add-btn {
          padding: 4px 12px;
          font-size: 0.78rem;
          font-weight: 500;
          font-family: var(--font-sans);
          color: var(--color-blue-500);
          background: transparent;
          border: 1px solid var(--color-blue-500);
          border-radius: var(--radius-sm);
          cursor: pointer;
          transition: all var(--transition-fast);
        }
        .amazon-scraper__add-btn:hover {
          color: #fff;
          background: var(--color-blue-600);
          border-color: var(--color-blue-600);
        }
        .amazon-scraper__added-label {
          font-size: 0.75rem;
          color: var(--color-teal-500);
          font-weight: 500;
        }
        .amazon-scraper__empty {
          padding: 32px 16px;
          text-align: center;
          font-size: 0.85rem;
          color: var(--text-muted);
        }
      `}</style>
    </div>
  );
}
