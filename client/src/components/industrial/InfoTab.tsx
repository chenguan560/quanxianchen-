import { useTranslation } from 'react-i18next';
import EditableTitle from '../projectView/EditableTitle';
import type { IndustrialProject } from '../../types';

interface InfoTabProps {
  project: IndustrialProject;
  onSaveTitle?: (newTitle: string) => void;
  onDelete?: () => void;
  onRegenerateImage?: () => void;
  onBlueprint?: () => void;
  onViewAlternatives?: () => void;
}

export default function InfoTab({
  project,
  onSaveTitle,
  onDelete,
  onRegenerateImage,
  onBlueprint,
  onViewAlternatives,
}: InfoTabProps) {
  const { t } = useTranslation();
  const dims = project.dimensions || { width: 135, height: 18, depth: 52 };
  const { costSummary } = project;

  return (
    <>
      <div className="ind-workspace">
        <div className="ind-preview-shell">
          <div className="ind-preview-stage">
            <div className="ind-device-card">
              <div className="ind-device-camera-bar" />
              <div className="ind-device-screen">
                <div className="ind-device-screen-title">{project.title}</div>
                <div className="ind-device-screen-copy">{project.generatedDescription || project.description}</div>
              </div>
              <div className="ind-device-dock" />
            </div>
            <div className="ind-dim ind-dim-top">{dims.width}mm</div>
            <div className="ind-dim ind-dim-right">{dims.height}mm</div>
            <div className="ind-dim ind-dim-bottom">{dims.depth}mm</div>
          </div>
          <div className="ind-preview-toolbar">
            <button className="btn-ind" onClick={onRegenerateImage}>{t('industrial.info.regenerateImage')}</button>
            <button className="btn-ind" onClick={onBlueprint}>{t('industrial.info.blueprint')}</button>
          </div>
        </div>

        <div className="ind-info-shell">
          <div className="ind-project-title">
            {onSaveTitle ? (
              <EditableTitle value={project.title} onSave={onSaveTitle} />
            ) : (
              project.title
            )}
          </div>
          <div className="ind-project-tags">
            {(project.tags || []).map((tag, i) => (
              <span key={`${tag}-${i}`} className="ind-project-tag">{tag}</span>
            ))}
          </div>

          <div className="ind-detail-block">
            <div className="ind-detail-label">{t('industrial.info.userDescription')}</div>
            <div className="ind-detail-box">{project.prompt || project.description}</div>
          </div>

          <div className="ind-detail-block">
            <div className="ind-detail-label">{t('industrial.info.blueprintDescription')}</div>
            <div className="ind-detail-text">{project.generatedDescription || project.description}</div>
          </div>

          <div className="ind-card">
            <div className="ind-card-header">
              <span className="ind-card-title">{t('industrial.info.costTable')}</span>
            </div>
            <table className="ind-table">
              <thead>
                <tr>
                  <th>{t('industrial.info.category')}</th>
                  <th>{t('industrial.info.parts')}</th>
                  <th className="text-right">{t('industrial.info.cost')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{t('industrial.info.electrical')}</td>
                  <td>{costSummary.electricalCount}</td>
                  <td className="text-right">${costSummary.electricalCost.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>{t('industrial.info.mechanical')}</td>
                  <td>{costSummary.mechanicalCount}</td>
                  <td className="text-right">${costSummary.mechanicalCost.toFixed(2)}</td>
                </tr>
                <tr className="total-row">
                  <td>{t('industrial.info.total')}</td>
                  <td>{costSummary.electricalCount + costSummary.mechanicalCount}</td>
                  <td className="text-right">${costSummary.grandTotal.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="ind-card">
            <div className="ind-card-header">
              <span className="ind-card-title">{t('industrial.info.projectOverview')}</span>
            </div>
            <div className="info-summary">
              <div className="thumbnail">⚙</div>
              <div className="details">
                <p>{project.info.summary}</p>
                <div className="info-features">
                  {project.info.features.map((f, i) => (
                    <span key={i} className="tag">{f}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="danger-zone">
            <span className="warning-text">{t('industrial.info.dangerZone')}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-ind" onClick={onViewAlternatives}>{t('industrial.info.viewPlan')}</button>
              <button className="btn-ind btn-ind-danger" onClick={onDelete}>{t('industrial.info.deleteProject')}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
