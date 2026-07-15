import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { HardwareProject } from '../../types';
import { exportProject } from '../../api';
import CollapsibleSection from './CollapsibleSection';
import VersionSwitcher from '../VersionSwitcher';

interface VersionTabProps {
  project: HardwareProject;
  onProjectUpdate: (project: HardwareProject) => void;
}

export default function VersionTab({ project, onProjectUpdate }: VersionTabProps) {
  const { t } = useTranslation();

  const handleVersionSwitch = useCallback(
    (updatedProject: HardwareProject) => {
      onProjectUpdate(updatedProject);
    },
    [onProjectUpdate],
  );

  const handleVersionCreated = useCallback(
    (updatedProject: HardwareProject) => {
      onProjectUpdate(updatedProject);
    },
    [onProjectUpdate],
  );

  const handleExport = useCallback(
    async (format: 'json' | 'html' | 'markdown' | 'pdf') => {
      try {
        await exportProject(project.id, format);
      } catch (err) {
        console.error('Export failed', err);
      }
    },
    [project.id],
  );

  return (
    <div className="tab-content">
      {/* Version Management */}
      <CollapsibleSection title={t('project.versions')} defaultOpen>
        <VersionSwitcher
          projectId={project.id}
          currentVersionIndex={project.currentVersionIndex}
          onVersionSwitch={handleVersionSwitch}
          onVersionCreated={handleVersionCreated}
        />
      </CollapsibleSection>

      {/* Export Options */}
      <CollapsibleSection title={t('versionTab.export')} defaultOpen>
        <div className="export-options">
          <p className="export-description">{t('versionTab.exportDescription')}</p>
          <div className="export-buttons">
            <button
              className="btn btn-primary"
              onClick={() => handleExport('json')}
              title={t('project.exportJson')}
              type="button"
            >
              {t('project.exportJson')}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => handleExport('html')}
              title={t('project.exportHtml')}
              type="button"
            >
              {t('project.exportHtml')}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => handleExport('markdown')}
              title={t('project.exportMarkdown')}
              type="button"
            >
              {t('project.exportMarkdown')}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => handleExport('pdf')}
              title={t('project.exportPdf', '导出 PDF')}
              type="button"
            >
              {t('project.exportPdf', '导出 PDF')}
            </button>
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}
