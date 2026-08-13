import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getProject, deleteProject, exportProject, updateProjectTitle, publishProject, unpublishProject, enrichAlternativeImages } from '../api';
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
import ManufacturingDeployPanel from '../components/ManufacturingDeployPanel';
import FirmwareDeployPanel from '../components/FirmwareDeployPanel';
import DevOpsDeployPanel from '../components/DevOpsDeployPanel';
import ConfirmDialog from '../components/ui-kit/ConfirmDialog';
import Skeleton, { SkeletonPanel } from '../components/Skeleton';

export default function ProjectView() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<HardwareProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState<'json' | 'html' | 'markdown' | 'pdf' | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // 静默补图：替代零件存在缺图时调用服务端补齐，成功后合并回 project 状态
  // （补图是增强功能，失败不影响页面展示）
  const enrichMissingImages = useCallback((p: HardwareProject) => {
    const missing = p.part?.alternativeComponents?.some(g =>
      g.alternatives.some(a => !a.imageUrl)
    );
    if (!id || !missing) return;
    enrichAlternativeImages(id)
      .then(res => {
        if (res.success && res.alternativeComponents) {
          setProject(prev =>
            prev ? { ...prev, part: { ...prev.part, alternativeComponents: res.alternativeComponents ?? prev.part?.alternativeComponents ?? [] } } : prev
          );
        }
      })
      .catch(() => { /* 静默：补图失败不影响页面 */ });
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProject(id)
      .then(data => {
        setProject(data);
        enrichMissingImages(data);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, enrichMissingImages]);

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
    enrichMissingImages(updatedProject);
  }, [enrichMissingImages]);

  const handleVersionCreated = useCallback((updatedProject: HardwareProject) => {
    setProject(updatedProject);
    enrichMissingImages(updatedProject);
  }, [enrichMissingImages]);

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
    // 与内容布局同构的加载骨架（含标题行 + 面板网格），避免整页转圈与布局跳动
    return (
      <div className="project-view" role="status" aria-label={t('project.loading')}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Skeleton variant="text" width={280} height={26} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Skeleton variant="rect" width={180} height={34} />
            <Skeleton variant="rect" width={64} height={34} />
          </div>
        </div>
        <div className="project-grid">
          <SkeletonPanel titleWidth="32%" lines={4} />
          <SkeletonPanel titleWidth="24%" lines={6} />
        </div>
        <div className="project-grid">
          <SkeletonPanel titleWidth="30%" lines={5} />
          <SkeletonPanel titleWidth="28%" lines={4} />
        </div>
        <div className="project-grid">
          <SkeletonPanel titleWidth="36%" showHeader={false}>
            <Skeleton variant="rect" height={180} />
          </SkeletonPanel>
        </div>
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
          <button
            className="btn btn-secondary"
            style={{ fontSize: '0.85em' }}
            onClick={async () => {
              if (!id || !project) return;
              setPublishing(true);
              try {
                if (project.publish?.isPublished) {
                  await unpublishProject(id);
                  setProject({ ...project, publish: { ...(project.publish ?? { visibility: 'private', exportFormats: [] }), isPublished: false, publishedAt: project.publish?.publishedAt } });
                } else {
                  const result = await publishProject(id);
                  setProject({ ...project, publish: { ...(project.publish ?? { visibility: 'private', exportFormats: [] }), isPublished: true, publishedAt: result.publishedAt } });
                }
              } catch (e: any) {
                // ignore
              } finally {
                setPublishing(false);
              }
            }}
            disabled={publishing}
          >
            {publishing ? '...' : project?.publish?.isPublished ? t('project.unpublish', '取消发布') : t('project.publish', '发布项目')}
          </button>
          <Link to="/" className="btn btn-secondary btn-back">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="back-arrow-icon">
              <path d="M10.5 3.5L6 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back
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

      <ConfirmDialog
        open={showConfirm}
        title={t('project.deleteConfirm')}
        variant="danger"
        confirmText={t('project.delete')}
        loading={deleting}
        loadingText={t('project.deleting')}
        cancelText={t('project.cancel')}
        onConfirm={handleDelete}
        onCancel={() => setShowConfirm(false)}
      />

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

      <div className="project-grid">
          <ErrorBoundary fallbackTitle="制造部署">
          <ManufacturingDeployPanel deploy={project.manufacturingDeploy} projectTitle={project.title} />
        </ErrorBoundary>
        <ErrorBoundary fallbackTitle="固件部署">
          <FirmwareDeployPanel deploy={project.firmwareDeploy} projectTitle={project.title} />
        </ErrorBoundary>
      </div>

      <div className="project-grid">
        <ErrorBoundary fallbackTitle="DevOps 部署">
          <DevOpsDeployPanel deploy={project.devOps} projectTitle={project.title} />
        </ErrorBoundary>
      </div>
    </div>
  );
}
