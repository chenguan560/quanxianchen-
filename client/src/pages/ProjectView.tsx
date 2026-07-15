import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getProject, deleteProject, exportProject, updateProjectTitle } from '../api';
import type { HardwareProject } from '../types';

import EditableTitle from '../components/projectView/EditableTitle';
import ErrorBoundary from '../components/ErrorBoundary';
import InfoPanel from '../components/InfoPanel';
import BOMPanel from '../components/BOMPanel';
import WiringPanel from '../components/WiringPanel';
import MechPanel from '../components/MechPanel';
import PCBPanel from '../components/PCBPanel';
import FirmwarePanel from '../components/FirmwarePanel';
import FirmwareAndPCBPanel from '../components/FirmwareAndPCBPanel';
import InstructionsPanel from '../components/InstructionsPanel';
import PartPanel from '../components/PartPanel';
import VersionSwitcher from '../components/VersionSwitcher';

export default function ProjectView() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<HardwareProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState<'json' | 'html' | 'markdown' | 'pdf' | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProject(id)
      .then(setProject)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await deleteProject(id);
      navigate('/');
    } catch (err: any) {
      setError(err.message || t('project.deleteError'));
      setShowConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleVersionSwitch = useCallback((updatedProject: HardwareProject) => {
    setProject(updatedProject);
  }, []);

  const handleVersionCreated = useCallback((updatedProject: HardwareProject) => {
    setProject(updatedProject);
  }, []);

  const handleTitleSave = useCallback(async (newTitle: string) => {
    if (!id || !project) return;
    try {
      const updated = await updateProjectTitle(id, newTitle);
      setProject(updated);
    } catch (err: any) {
      setError(err.message);
    }
  }, [id, project]);

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
        <p style={{ color: 'var(--color-text-secondary)' }}>{t('project.loading')}</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div className="error-message" style={{ display: 'inline-block' }}>
          {error || t('project.notFound')}
        </div>
        <br /><br />
        <Link to="/" className="btn btn-primary">{t('project.backToHome')}</Link>
      </div>
    );
  }

  return (
    <div className="project-view">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <EditableTitle
          value={project.title}
          onSave={handleTitleSave}
        />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <VersionSwitcher
            projectId={project.id}
            currentVersionIndex={project.currentVersionIndex}
            onVersionSwitch={handleVersionSwitch}
            onVersionCreated={handleVersionCreated}
          />
          <div className="btn-group" style={{ display: 'flex', gap: 4 }}>
            <button
              className="btn btn-secondary"
              style={{ fontSize: '0.85em' }}
              onClick={async () => {
                if (!id) return;
                setExporting('json');
                try { await exportProject(id, 'json'); } finally { setExporting(null); }
              }}
              disabled={exporting !== null}
            >
              {exporting === 'json' ? '...' : t('project.exportJson')}
            </button>
            <button
              className="btn btn-secondary"
              style={{ fontSize: '0.85em' }}
              onClick={async () => {
                if (!id) return;
                setExporting('html');
                try { await exportProject(id, 'html'); } finally { setExporting(null); }
              }}
              disabled={exporting !== null}
            >
              {exporting === 'html' ? '...' : t('project.exportHtml')}
            </button>
            <button
              className="btn btn-secondary"
              style={{ fontSize: '0.85em' }}
              onClick={async () => {
                if (!id) return;
                setExporting('markdown');
                try { await exportProject(id, 'markdown'); } finally { setExporting(null); }
              }}
              disabled={exporting !== null}
            >
              {exporting === 'markdown' ? '...' : t('project.exportMarkdown')}
            </button>
            <button
              className="btn btn-secondary"
              style={{ fontSize: '0.85em' }}
              onClick={async () => {
                if (!id) return;
                setExporting('pdf');
                try { await exportProject(id, 'pdf'); } finally { setExporting(null); }
              }}
              disabled={exporting !== null}
            >
              {exporting === 'pdf' ? '...' : t('project.exportPdf', '导出 PDF')}
            </button>
          </div>
          <Link to="/" className="btn btn-secondary btn-back">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="back-arrow-icon">
              <path d="M10.5 3.5L6 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t('project.back').replace('← ', '')}
          </Link>
          <button
            className="btn btn-secondary"
            style={{ color: 'var(--color-danger)', borderColor: 'rgba(239,68,68,0.3)' }}
            onClick={() => setShowConfirm(true)}
          >
            {t('project.delete')}
          </button>
        </div>
      </div>

      {showConfirm && (
        <div className="confirm-overlay" onClick={() => setShowConfirm(false)}>
          <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
            <p>{t('project.deleteConfirm')}</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setShowConfirm(false)}>{t('project.cancel')}</button>
              <button className="btn btn-primary" style={{ background: 'var(--color-danger)' }} onClick={handleDelete} disabled={deleting}>
                {deleting ? t('project.deleting') : t('project.delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="project-grid">
        <ErrorBoundary fallbackTitle={t('panel.projectOverview')}><InfoPanel info={project.info} /></ErrorBoundary>
        <ErrorBoundary fallbackTitle={t('panel.bom')}><BOMPanel bom={project.bom} /></ErrorBoundary>
      </div>

      <div className="project-grid">
        <ErrorBoundary fallbackTitle={t('panel.wiringDiagram')}><WiringPanel wiring={project.wiring} /></ErrorBoundary>
        <ErrorBoundary fallbackTitle={t('panel.mechanicalLayout')}><MechPanel mech={project.mech} /></ErrorBoundary>
      </div>

      <div className="project-grid">
        <ErrorBoundary fallbackTitle={t('panel.firmwareAndPCB')}>
          <FirmwareAndPCBPanel
            pcb={project.pcb}
            firmware={project.firmware}
          />
        </ErrorBoundary>
        <ErrorBoundary fallbackTitle={t('panel.assemblyInstructions')}><InstructionsPanel instructions={project.instructions} /></ErrorBoundary>
      </div>

      <div className="project-grid">
        <ErrorBoundary fallbackTitle={t('panel.alternativeParts')}><PartPanel
          part={project.part}
          bomItems={project.bom.items.map(i => ({ id: i.id, name: i.name }))}
        /></ErrorBoundary>
      </div>
    </div>
  );
}
