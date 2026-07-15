import { useTranslation } from 'react-i18next';
import type { Part } from '../types';

interface PartPanelProps {
  part: Part;
  bomItems: { id: string; name: string }[];
}

export default function PartPanel({ part, bomItems }: PartPanelProps) {
  const { t } = useTranslation();

  if (!part.alternativeComponents || part.alternativeComponents.length === 0) {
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
        {part.alternativeComponents.map((group, gi) => {
          const origItem = bomItems.find(i => i.id === group.forComponent);
          return (
            <div key={gi} className="alternative-group">
              <div className="alternative-for">
                {t('part.alternativesFor')} {origItem?.name || group.forComponent}
              </div>
              {group.alternatives.map((alt, ai) => (
                <div key={ai} className="alternative-item">
                  <div>
                    <div className="alternative-name">{alt.name}</div>
                    <div className="alternative-notes">{alt.notes}</div>
                  </div>
                  <div className="alternative-price">${alt.price.toFixed(2)}</div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
