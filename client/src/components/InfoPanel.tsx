import { useTranslation } from 'react-i18next';
import type { ProjectInfo } from '../types';

interface InfoPanelProps {
  info: ProjectInfo;
}

export default function InfoPanel({ info }: InfoPanelProps) {
  const { t } = useTranslation();

  return (
    <div className="panel">
      <div className="panel-header">{t('panel.projectOverview')}</div>
      <div className="panel-body">
        <p className="info-summary">{info.summary}</p>

        <div className="info-tags">
          <span className={`tag tag-${info.complexity}`}>
            {info.complexity.charAt(0).toUpperCase() + info.complexity.slice(1)}
          </span>
          {info.components.slice(0, 5).map((c, i) => (
            <span key={i} className="tag" style={{ background: 'rgba(59,130,246,0.15)', color: '#60a5fa' }}>
              {c}
            </span>
          ))}
        </div>

        {info.features.length > 0 && (
          <>
            <h4 style={{ marginBottom: 8, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>{t('panel.keyFeatures')}</h4>
            <ul className="info-features">
              {info.features.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
