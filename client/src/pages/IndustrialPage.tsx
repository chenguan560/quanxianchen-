import { useState, useCallback, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getProject, updateProjectTitle, deleteProject, exportProject, enrichWiring, generateDocument, publishProject } from '../api';
import type { IndustrialTab, IndustrialProject, HardwareProject } from '../types';
import IndustrialNavbar from '../components/industrial/IndustrialNavbar';
import ChatPanel from '../components/industrial/ChatPanel';
import InfoTab from '../components/industrial/InfoTab';
import PartsTab from '../components/industrial/PartsTab';
import WiringTab from '../components/industrial/WiringTab';
import MechTab from '../components/industrial/MechTab';
import InstructionsTab from '../components/industrial/InstructionsTab';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import '../styles/industrial.css';

function inferDimensions(project: HardwareProject) {
  if (project.mech.enclosure) {
    return project.mech.enclosure;
  }

  const comps = project.mech.components;
  if (comps.length === 0) {
    return { width: 135, height: 18, depth: 52 };
  }

  const width = Math.max(...comps.map((c) => Math.abs(c.position.x) + c.width));
  const depth = Math.max(...comps.map((c) => Math.abs(c.position.z) + c.depth));
  const height = Math.max(...comps.map((c) => Math.abs(c.position.y) + c.height));

  return {
    width: Math.round(width * 10) / 10,
    height: Math.round(height * 10) / 10,
    depth: Math.round(depth * 10) / 10,
  };
}

function mapToIndustrialProject(project: HardwareProject): IndustrialProject {
  const dimensions = inferDimensions(project);
  const tags = [...project.info.features, ...project.info.components]
    .filter(Boolean)
    .slice(0, 8);

  return {
    id: project.id,
    title: project.title,
    description: project.info.summary,
    createdAt: project.createdAt,
    prompt: project.prompt,
    generatedDescription: project.info.summary,
    tags,
    dimensions,
    info: {
      summary: project.info.summary,
      thumbnail: 'device-preview',
      features: project.info.features,
    },
        parts: (project.bom?.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      qty: item.quantity,
      unitPrice: item.price,
      totalPrice: item.price * item.quantity,
      category: item.category === 'structural' ? 'Mechanical' : 'Electrical',
      datasheet: item.purchaseLinks?.[0],
      sources: item.purchaseLinks?.length > 0
        ? item.purchaseLinks.map((link) => {
            const value = link.toLowerCase();
            if (value.includes('amazon')) return '亚马逊';
            if (value.includes('aliexpress')) return '速卖通';
            if (value.includes('ebay')) return 'eBay';
            return '供应商';
          })
        : ['速卖通', '亚马逊', 'eBay'],
      imageUrl: item.imageUrl,
      added: true,
    })),
        costSummary: (() => {
      const items = project.bom?.items ?? [];
      const electricalItems = items.filter((item) => item.category !== 'structural');
      const mechanicalItems = items.filter((item) => item.category === 'structural');
      return {
        electricalCount: electricalItems.length,
        electricalCost: electricalItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
        mechanicalCount: mechanicalItems.length,
        mechanicalCost: mechanicalItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
        grandTotal: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      };
    })(),
    wiring: {
      components: project.wiring.components.map((component, index) => ({
        id: component.id,
        name: component.name,
        type: component.type,
        x: 110 + (index % 3) * 170,
        y: 90 + Math.floor(index / 3) * 120,
      })),
      connections: project.wiring.connections.map((connection) => ({
        from: connection.from.split(':')[0],
        to: connection.to.split(':')[0],
        color: connection.color,
        type: connection.type,
      })),
    },
    mech: {
      components: (() => {
        const bomItems = project.bom?.items ?? [];
        const bomMap = new Map<string, string>();
        for (const item of bomItems) {
          const key = item.name.toLowerCase().trim();
          if (item.imageUrl && !bomMap.has(key)) {
            bomMap.set(key, item.imageUrl);
          }
        }
        return project.mech.components.map((component) => ({
          id: component.id,
          name: component.name,
          width: component.width,
          height: component.height,
          depth: component.depth,
          position: component.position,
          color: component.color,
          imageUrl: bomMap.get(component.name.toLowerCase().trim()),
        }));
      })(),
      enclosure: project.mech.enclosure ?? null,
    },
        instructions: project.instructions.steps.map((step) => ({
      stepNumber: step.stepNumber,
      title: step.title,
      description: step.description,
      duration: step.duration,
      warnings: step.warnings,
      imageUrl: step.imageUrl,
    })),
    tools: project.instructions.tools,
    estimatedTime: project.instructions.estimatedTime,
  };
}

export default function IndustrialPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<IndustrialTab>('info');
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [project, setProject] = useState<IndustrialProject | null>(null);
  const [currentVersionLabel, setCurrentVersionLabel] = useState('');
  const [versionCount, setVersionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // 富化操作独立 loading：不触发整页骨架屏（loadProject 内部会用整页 loading）
  const [enriching, setEnriching] = useState(false);

  const handleBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  const loadProject = useCallback(() => {
    if (!projectId) return;
    setLoading(true);
    setError('');
    getProject(projectId)
      .then((data) => {
        // 提取版本信息
        const currentVersion = data.versions?.[data.currentVersionIndex];
        setCurrentVersionLabel(currentVersion?.versionLabel ?? 'v1');
        setVersionCount(data.versions?.length ?? 0);
        setProject(mapToIndustrialProject(data));
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleSaveTitle = useCallback(async (newTitle: string) => {
    if (!projectId) return;
    try {
      await updateProjectTitle(projectId, newTitle);
      loadProject(); // 重新加载项目
    } catch {
      // 静默失败，title 会通过 reload 恢复
    }
  }, [projectId, loadProject]);

  const handleDownload = useCallback(() => {
    if (!project) return;
    try {
      exportProject(project.id, 'json');
      showToast(t('industrial.toast.downloadSuccess', '项目已导出'), 'success');
    } catch {
      showToast(t('industrial.toast.downloadFailed', '导出失败'), 'error');
    }
  }, [project, showToast, t]);

    const handlePublish = useCallback(async () => {
    if (!project) return;
    try {
      const result = await publishProject(project.id);
      showToast(`${t('industrial.toast.publishSuccess', '项目已发布')} ${result.link || ''}`, 'success');
    } catch (e: any) {
      showToast(e.message || t('industrial.toast.publishFailed', '发布失败'), 'error');
    }
  }, [project, showToast, t]);

  const handleEnrichWiring = useCallback(async () => {
    if (!project || enriching) return;
    setEnriching(true);
    try {
      await enrichWiring(project.id);
      showToast(t('industrial.toast.enrichSuccess', '接线图已富化'), 'success');
      await loadProject();
    } catch (e: any) {
      showToast(e.message || t('industrial.toast.enrichFailed', '富化失败'), 'error');
    } finally {
      setEnriching(false);
    }
  }, [project, enriching, showToast, t, loadProject]);

    const handlePdfDownload = useCallback(() => {
    if (!project) return;
    exportProject(project.id, 'pdf')
      .then(() => showToast(t('industrial.toast.downloadSuccess', 'PDF 已导出'), 'success'))
      .catch(() => showToast(t('industrial.toast.downloadFailed', 'PDF 导出失败'), 'error'));
  }, [project, showToast, t]);

    const handleGenerateDoc = useCallback(async () => {
    if (!project) return;
    try {
      const blobUrl = await generateDocument(project.id);
      window.open(blobUrl, '_blank');
      showToast(t('industrial.toast.docGenerated', '文档已生成'), 'success');
    } catch (e: any) {
      showToast(e.message || t('industrial.toast.docFailed', '文档生成失败'), 'error');
    }
  }, [project, showToast, t]);

  const handleDelete = useCallback(async () => {
    if (!project) return;
    setDeleting(true);
    try {
      await deleteProject(project.id);
      showToast(t('industrial.toast.deleteSuccess', '项目已删除'), 'success');
      navigate('/');
    } catch {
      showToast(t('industrial.toast.deleteFailed', '删除失败'), 'error');
      setDeleting(false);
      setDeleteModalOpen(false);
    }
  }, [project, navigate, showToast, t]);

  const handleDeleteClick = useCallback(() => {
    setDeleteModalOpen(true);
  }, []);

  const handleDeleteCancel = useCallback(() => {
    if (!deleting) {
      setDeleteModalOpen(false);
    }
  }, [deleting]);

    const tabCount = useMemo(() => ({
    info: 0,
    wiring: project?.wiring?.connections?.length ?? 0,
    mech: project?.mech?.components?.length ?? 0,
    instructions: project?.instructions?.length ?? 0,
    parts: project?.parts?.length ?? 0,
  }), [project]);

  const renderTabContent = useCallback(() => {
    if (!project) return null;
    switch (activeTab) {
      case 'info':
        return (
          <InfoTab
            project={project}
            onSaveTitle={handleSaveTitle}
            onDelete={handleDeleteClick}
          />
        );
      case 'wiring':
        return <WiringTab project={project} onEnrichWiring={handleEnrichWiring} />;
      case 'mech':
        return <MechTab project={project} />;
      case 'instructions':
        return <InstructionsTab project={project} />;
      case 'parts':
        return <PartsTab project={project} />;
      default:
        return null;
    }
  }, [activeTab, project]);

  if (loading) {
    return (
      <div className="industrial-theme">
        <div className="ind-loading-skeleton">
          <div className="ind-loading-skeleton-chat">
            <div className="ind-skeleton ind-skeleton-bar ind-skeleton-bar--md" style={{ height: 24 }} />
            <div className="ind-skeleton ind-skeleton-bar ind-skeleton-bar--lg" />
            <div className="ind-skeleton ind-skeleton-block" />
            <div className="ind-skeleton ind-skeleton-block" style={{ height: 80 }} />
            <div className="ind-skeleton ind-skeleton-bar ind-skeleton-bar--full" />
          </div>
          <div className="ind-loading-skeleton-content">
            <div className="ind-loading-skeleton-nav">
              <div className="ind-skeleton ind-skeleton-bar ind-skeleton-bar--sm" style={{ height: 28 }} />
              <div className="ind-skeleton ind-skeleton-bar ind-skeleton-bar--md" style={{ height: 28 }} />
              <div className="ind-skeleton ind-skeleton-bar ind-skeleton-bar--lg" style={{ height: 28 }} />
            </div>
            <div className="ind-skeleton ind-skeleton-block" />
            <div className="ind-skeleton-row">
              <div className="ind-skeleton ind-skeleton-block" style={{ flex: 1, height: 200 }} />
              <div className="ind-skeleton ind-skeleton-block" style={{ flex: 1, height: 200 }} />
            </div>
            <div className="ind-skeleton ind-skeleton-block" style={{ height: 60 }} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="industrial-theme">
        <div className="ind-error-state">
          <div className="error-icon">⚠️</div>
          <div className="error-title">{t('industrial.error.loadFailed', '加载失败')}</div>
          <div className="error-detail">{error || t('industrial.error.notFound', '项目不存在或已被删除')}</div>
          <button className="btn-ind" onClick={() => navigate('/')}>
            {t('industrial.error.backHome', '返回首页')}
          </button>
          <button className="btn-ind" onClick={loadProject} style={{ marginLeft: 8 }}>
            {t('industrial.error.retry', '重试')}
          </button>
        </div>
      </div>
    );
  }

    return (
    <>
      <div className="industrial-theme">
      <div className="industrial-layout">
        <div className={`industrial-chat${chatCollapsed ? ' collapsed' : ''}`}>
          <ChatPanel
            projectId={project.id}
            projectTitle={project.title}
            versionLabel={currentVersionLabel}
            versionCount={versionCount}
            onRefresh={loadProject}
            onCollapse={() => setChatCollapsed(true)}
          />
        </div>

        <div className="industrial-content">
          <IndustrialNavbar
            projectTitle={project.title}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onToggleChat={() => setChatCollapsed(c => !c)}
            onBack={handleBack}
            onDownload={handleDownload}
            onPublish={handlePublish}
            onEnrichWiring={handleEnrichWiring}
            enriching={enriching}
            onPdfDownload={handlePdfDownload}
            onGenerateDoc={handleGenerateDoc}
            onDelete={handleDeleteClick}
            tabCount={tabCount}
          />
          <div className="industrial-content-area">
            {renderTabContent()}
          </div>
        </div>

        <button
          className="chat-toggle-btn"
          onClick={() => setChatCollapsed(c => !c)}
          title={chatCollapsed ? 'Open chat' : 'Close chat'}
        >
          {chatCollapsed ? '💬' : '✕'}
        </button>
      </div>
    </div>

    <ConfirmModal
        open={deleteModalOpen}
        title={t("industrial.deleteModal.title", "确认删除")}
        message={t("industrial.deleteModal.message", "确定要删除此项目吗？此操作不可撤销。")}
        confirmLabel={t("common.delete", "删除")}
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={handleDeleteCancel}
        />

    </>
  );
}

