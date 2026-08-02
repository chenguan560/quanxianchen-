import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import EditableTitle from '../projectView/EditableTitle';
import BlueprintGenerator, { type ViewMode, type BlueprintTheme } from './BlueprintGenerator';
import BlueprintSVG from './BlueprintSVG';
import type { IndustrialProject } from '../../types';

interface InfoTabProps {
  project: IndustrialProject;
  onSaveTitle?: (newTitle: string) => void;
  onDelete?: () => void;
  onRegenerateImage?: () => void;
  onViewAlternatives?: () => void;
}

const VIEW_CYCLE: ViewMode[] = ['isometric', 'top', 'front', 'side'];
const VIEW_MODE_KEY = 'hardwareforge-viewmode';
const THEME_CYCLE: BlueprintTheme[] = ['blueprint', 'modern', 'minimal'];

export default function InfoTab({
  project,
  onSaveTitle,
  onDelete,
  onRegenerateImage,
  onViewAlternatives,
}: InfoTabProps) {
  const { t } = useTranslation();
  const { costSummary } = project;
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem(VIEW_MODE_KEY);
    return (VIEW_CYCLE as readonly string[]).includes(saved ?? '') ? (saved as ViewMode) : 'isometric';
  });
  const [theme, setTheme] = useState<BlueprintTheme>('blueprint');

  // 视图选择跨会话持久化（刷新不再回退 isometric）
  useEffect(() => {
    localStorage.setItem(VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  const handleRegenerate = useCallback(() => {
    setViewMode(prev => {
      const idx = VIEW_CYCLE.indexOf(prev);
      return VIEW_CYCLE[(idx + 1) % VIEW_CYCLE.length];
    });
    onRegenerateImage?.();
  }, [onRegenerateImage]);

  const handleViewAlternatives = useCallback(() => {
    setTheme(prev => {
      const idx = THEME_CYCLE.indexOf(prev);
      return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    });
    onViewAlternatives?.();
  }, [onViewAlternatives]);

  return (
    <>
      <div className="ind-workspace">
        <div className="ind-preview-shell">
          <div className="ind-preview-stage">
            <BlueprintGenerator
              components={project.mech?.components ?? []}
              enclosure={project.mech?.enclosure ?? null}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              theme={theme}
            />
          </div>
          <div className="ind-preview-toolbar">
            <button className="btn-ind" onClick={handleRegenerate}>
              {t('industrial.info.cycleView')}: {t(`industrial.info.viewModes.${viewMode}`)}
            </button>
            <button className="btn-ind" onClick={handleViewAlternatives}>
              {t('industrial.info.cycleTheme')}: {t(`industrial.info.themes.${theme}`)}
            </button>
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
              <div className="thumbnail"><BlueprintSVG components={project.mech?.components ?? []} enclosure={project.mech?.enclosure ?? null} thumbnail /></div>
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
              <button className="btn-ind btn-ind-danger" onClick={onDelete}>
                {t('industrial.info.deleteProject')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}