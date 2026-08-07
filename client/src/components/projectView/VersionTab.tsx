import { useCallback, useRef, useState } from 'react';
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
  // 导出进行中状态：防重复点击/回车并发触发多个导出请求
  const [exporting, setExporting] = useState<null | 'json' | 'html' | 'markdown' | 'pdf'>(null);
  const [exportError, setExportError] = useState('');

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
      if (exporting) return; // 重入保护：已有导出在进行
      setExporting(format);
      setExportError('');
      try {
        await exportProject(project.id, format);
      } catch (err) {
        console.error('Export failed', err);
        setExportError(t('versionTab.exportFailed', '导出失败，请稍后重试'));
      } finally {
        setExporting(null);
      }
    },
    [project.id, exporting, t],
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
      <CollapsibleSection title={t('versionTab.export')} defaultOpen={false}>
        <div className="export-options">
          <p className="export-description">{t('versionTab.exportDescription')}</p>
          {exportError && <p className="export-error" role="alert">{exportError}</p>}
          <div className="export-buttons">
            <button
              className="btn btn-primary"
              onClick={() => handleExport('json')}
              title={t('project.exportJson')}
              type="button"
              disabled={exporting !== null}
            >
              {exporting === 'json' ? '…' : t('project.exportJson')}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => handleExport('html')}
              title={t('project.exportHtml')}
              type="button"
              disabled={exporting !== null}
            >
              {exporting === 'html' ? '…' : t('project.exportHtml')}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => handleExport('markdown')}
              title={t('project.exportMarkdown')}
              type="button"
              disabled={exporting !== null}
            >
              {exporting === 'markdown' ? '…' : t('project.exportMarkdown')}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => handleExport('pdf')}
              title={t('project.exportPdf', '导出 PDF')}
              type="button"
              disabled={exporting !== null}
            >
              {exporting === 'pdf' ? '…' : t('project.exportPdf', '导出 PDF')}
            </button>
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}
