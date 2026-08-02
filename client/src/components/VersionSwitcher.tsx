import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getVersions,
  createVersion,
  switchVersion,
  diffVersions,
  snapshotVersion,
  rollbackToVersion,
  forkFromVersion,
} from '../api';
import type {
  HardwareProject,
  ProjectVersionSummary,
  VersionDiffResponse,
  VersionRollbackResponse,
} from '../types';

interface Props {
  projectId: string;
  currentVersionIndex: number;
  onVersionSwitch: (project: HardwareProject) => void;
  onVersionCreated: (project: HardwareProject) => void;
}

// 模块名 → 显示颜色
const MODULE_COLORS: Record<string, string> = {
  info: '#3b82f6',
  bom: '#22c55e',
  wiring: '#f59e0b',
  mech: '#ef4444',
  instructions: '#8b5cf6',
  pcb: '#14b8a6',
  firmware: '#ec4899',
  part: '#f97316',
};

export default function VersionSwitcher({
  projectId,
  currentVersionIndex,
  onVersionSwitch,
  onVersionCreated,
}: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<ProjectVersionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newPrompt, setNewPrompt] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [diffData, setDiffData] = useState<VersionDiffResponse | null>(null);
  const [showDiff, setShowDiff] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // snapshot
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [showSnapshotInput, setShowSnapshotInput] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);

  // rollback
  const [rollingBack, setRollingBack] = useState<string | null>(null);

  // fork
  const [forking, setForking] = useState<string | null>(null);
  const [forkLabel, setForkLabel] = useState('');
  const [forkPrompt, setForkPrompt] = useState('');
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const ALL_MODULES = Object.keys(MODULE_COLORS);

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError('');
    getVersions(projectId)
      .then(setVersions)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [open, projectId]);

  // 点击外部关闭
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  // 成功提示自动消失
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(''), 2500);
    return () => clearTimeout(timer);
  }, [success]);

  // ===== Switch =====
  const handleSwitch = async (v: ProjectVersionSummary) => {
    if (v.isCurrent) return;
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const project = await switchVersion(projectId, v.versionId);
      onVersionSwitch(project);
      setSuccess(t('project.versionSwitched', { label: v.versionLabel }));
      setOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ===== Create =====
  const handleCreate = async () => {
    if (!newPrompt.trim()) return;
    setCreating(true);
    setError('');
    setSuccess('');
    try {
      const { project } = await createVersion(
        projectId,
        newPrompt.trim(),
        newLabel.trim() || undefined,
        selectedModules.length > 0 ? selectedModules : undefined,
      );
      onVersionCreated(project);
      setNewPrompt('');
      setNewLabel('');
      setSelectedModules([]);
      setSuccess(t('project.versionCreated'));
      setOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  // ===== Diff =====
  const handleDiff = async (versionId: string) => {
    if (showDiff === versionId) {
      setShowDiff(null);
      setDiffData(null);
      return;
    }
    setError('');
    try {
      const data = await diffVersions(projectId, versionId);
      setDiffData(data);
      setShowDiff(versionId);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // ===== Snapshot =====
  const handleSnapshot = async () => {
    setSnapshotting(true);
    setError('');
    setSuccess('');
    try {
      const project = await snapshotVersion(
        projectId,
        snapshotLabel.trim() || undefined
      );
      onVersionCreated(project);
      setSnapshotLabel('');
      setShowSnapshotInput(false);
      setSuccess(t('project.snapshotCreated') || 'Snapshot created');
      setOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSnapshotting(false);
    }
  };

  // ===== Rollback =====
  const handleRollback = async (v: ProjectVersionSummary) => {
    setRollingBack(v.versionId);
    setError('');
    setSuccess('');
    try {
      const result: VersionRollbackResponse = await rollbackToVersion(
        projectId,
        v.versionId
      );
      onVersionCreated(result.project);
      setSuccess(
        t('project.rollbackSuccess', {
          label: v.versionLabel,
          newLabel: result.project.versions.at(-1)?.versionLabel ?? '',
        }) || `Rolled back to ${v.versionLabel}`
      );
      setOpen(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRollingBack(null);
    }
  };

  // ===== Fork =====
  const handleFork = async (v: ProjectVersionSummary) => {
    if (!forkLabel.trim() && !forkPrompt.trim()) return;
    setForking(v.versionId);
    setError('');
    setSuccess('');
    try {
      const project = await forkFromVersion(
        projectId,
        v.versionId,
        forkLabel.trim() || undefined,
        forkPrompt.trim() || undefined
      );
      onVersionCreated(project);
      setForkLabel('');
      setForkPrompt('');
      setForking(null);
      setSuccess(
        t('project.forkSuccess', {
          label: v.versionLabel,
          newLabel: project.versions.at(-1)?.versionLabel ?? '',
        }) || `Forked from ${v.versionLabel}`
      );
      setOpen(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // ===== Diff entries =====
  const diffEntries = diffData
    ? Object.entries(diffData.diff).filter(
        ([key]) => key !== 'versionId' && key !== 'versionLabel'
      )
    : [];

  // ===== Render helpers =====

  /** 模块标签 */
  const ModuleChips = ({ modules }: { modules?: string[] }) => {
    if (!modules || modules.length === 0) return null;
    return (
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 5 }}>
        {modules.map((m) => {
          const color = MODULE_COLORS[m] ?? '#888';
          return (
            <span
              key={m}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                padding: '2px 8px',
                fontSize: '0.68rem',
                fontWeight: 500,
                borderRadius: 10,
                background: color + '18',
                color: color,
                border: '1px solid ' + color + '35',
                lineHeight: '1.5',
                boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                transition: 'all 0.15s',
                cursor: 'default',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = color + '30';
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.12)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = color + '18';
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 1px 2px rgba(0,0,0,0.08)';
              }}
            >
              {m}
            </span>
          );
        })}
      </div>
    );
  };

  /** 版本描述文本（优先 modificationDescription，其次 prompt，最后 fallback） */
  const VersionDescription = ({ v }: { v: ProjectVersionSummary }) => {
    if (v.modificationDescription) {
      return (
        <div
          style={{
            color: 'var(--color-text)',
            fontSize: '0.8rem',
            lineHeight: 1.4,
            marginTop: 2,
          }}
        >
          {v.modificationDescription}
        </div>
      );
    }
    if (v.prompt) {
      return (
        <div
          style={{
            color: 'var(--color-text-secondary)',
            fontSize: '0.75rem',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {v.prompt}
        </div>
      );
    }
    return (
      <div
        style={{
          color: 'var(--color-text-tertiary)',
          fontSize: '0.75rem',
          fontStyle: 'italic',
        }}
      >
        {t('project.versionNoDescription') || '版本 ' + v.versionLabel}
      </div>
    );
  };

  return (
    <div ref={panelRef} style={{ position: 'relative' }}>
      <button
        className="btn btn-secondary"
        onClick={() => setOpen(!open)}
        style={{ fontSize: '0.85rem' }}
      >
        {t('project.versions')} ({currentVersionIndex + 1})
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            marginTop: 8,
            width: 460,
            maxHeight: 580,
            overflowY: 'auto',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            zIndex: 100,
            padding: 16,
          }}
        >
          {/* Header */}
          <div style={{ fontWeight: 700, marginBottom: 8, fontSize: '0.95rem' }}>
            {t('project.versions')}
          </div>

          {/* Error / Success */}
          {error && (
            <div
              className="error-message"
              style={{ marginBottom: 8, padding: '6px 10px', fontSize: '0.8rem' }}
            >
              {error}
            </div>
          )}
          {success && (
            <div
              style={{
                marginBottom: 8,
                padding: '6px 10px',
                fontSize: '0.8rem',
                borderRadius: 'var(--radius)',
                background: 'rgba(34,197,94,0.15)',
                color: 'var(--color-success, #22c55e)',
                border: '1px solid rgba(34,197,94,0.3)',
              }}
            >
              {success}
            </div>
          )}

          {/* Snapshot button */}
          <div style={{ marginBottom: 12 }}>
            {!showSnapshotInput ? (
              <button
                className="btn btn-primary"
                style={{
                  padding: '6px 14px',
                  fontSize: '0.8rem',
                  width: '100%',
                }}
                onClick={() => setShowSnapshotInput(true)}
              >
                📸 {t('project.snapshot') || '创建快照'}
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="text"
                  className="prompt-textarea"
                  style={{
                    flex: 1,
                    minHeight: 0,
                    padding: '6px 10px',
                    fontSize: '0.8rem',
                  }}
                  placeholder={t('project.snapshotLabelPlaceholder') || '快照标签（可选）'}
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  autoFocus
                />
                <button
                  className="btn btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                  onClick={handleSnapshot}
                  disabled={snapshotting}
                >
                  {snapshotting ? '…' : t('project.create') || '创建'}
                </button>
                <button
                  className="btn btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={() => {
                    setShowSnapshotInput(false);
                    setSnapshotLabel('');
                  }}
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Version list */}
          {loading && versions.length === 0 ? (
            <div style={{ padding: '8px 0' }}>
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  style={{
                    padding: '10px 10px',
                    marginBottom: 6,
                    borderRadius: 'var(--radius)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div
                    className="skeleton-line skeleton-line--title"
                    style={{ width: '40%', marginBottom: 8 }}
                  />
                  <div
                    className="skeleton-line skeleton-line--text"
                    style={{ marginBottom: 4 }}
                  />
                  <div
                    className="skeleton-line skeleton-line--text short"
                    style={{ marginBottom: 10 }}
                  />
                  <div style={{ display: 'flex', gap: 5, marginBottom: 8 }}>
                    <span className="skeleton-line skeleton-line--badge" />
                    <span className="skeleton-line skeleton-line--badge" />
                    <span className="skeleton-line skeleton-line--badge" />
                  </div>
                  <div
                    className="skeleton-line skeleton-line--text"
                    style={{ width: '30%', height: 10 }}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                marginBottom: 12,
                maxHeight: 300,
                overflowY: 'auto',
              }}
            >
              {versions.map((v) => (
                <div key={v.versionId} style={{ marginBottom: 2 }}>
                  {/* 主行 */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 'var(--radius)',
                      background: v.isCurrent
                        ? 'rgba(59,130,246,0.1)'
                        : 'transparent',
                      border: v.isCurrent
                        ? '1px solid rgba(59,130,246,0.3)'
                        : '1px solid transparent',
                      fontSize: '0.85rem',
                      transition: 'background 0.15s',
                    }}
                  >
                    {/* 左：版本信息 */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {/* 标题行 */}
                      <div
                        style={{
                          fontWeight: 600,
                          color: 'var(--color-text)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        {v.versionLabel}
                        {v.isCurrent && (
                          <span
                            style={{
                              color: 'var(--color-primary)',
                              fontSize: '0.7rem',
                              background: 'rgba(59,130,246,0.15)',
                              padding: '1px 6px',
                              borderRadius: 4,
                            }}
                          >
                            {t('project.currentVersion')}
                          </span>
                        )}
                      </div>

                      {/* 描述 */}
                      <VersionDescription v={v} />

                      {/* 模块标签 */}
                      <ModuleChips modules={v.affectedModules} />

                      {/* 时间 */}
                      <div
                        style={{
                          color: 'var(--color-text-tertiary)',
                          fontSize: '0.65rem',
                          marginTop: 3,
                        }}
                      >
                        {new Date(v.createdAt).toLocaleString()}
                      </div>
                    </div>

                    {/* 右：操作按钮 */}
                    <div
                      style={{
                        display: 'flex',
                        gap: 4,
                        flexShrink: 0,
                        flexWrap: 'wrap',
                        justifyContent: 'flex-end',
                      }}
                    >
                      {!v.isCurrent ? (
                        <>
                          <button
                            className="btn btn-secondary"
                            style={{ padding: '3px 7px', fontSize: '0.7rem' }}
                            onClick={() => handleSwitch(v)}
                            disabled={loading}
                            title={t('project.switchVersion')}
                          >
                            {t('project.switchVersion')}
                          </button>
                          <button
                            className="btn btn-secondary"
                            style={{ padding: '3px 7px', fontSize: '0.7rem' }}
                            onClick={() => handleDiff(v.versionId)}
                            title={t('project.versionDiff')}
                          >
                            {showDiff === v.versionId ? '✕' : t('project.versionDiff')}
                          </button>
                          {/* Rollback */}
                          <button
                            className="btn btn-secondary"
                            style={{
                              padding: '3px 7px',
                              fontSize: '0.7rem',
                              color: '#f59e0b',
                              borderColor: '#f59e0b44',
                            }}
                            onClick={() => handleRollback(v)}
                            disabled={rollingBack === v.versionId}
                            title={t('project.rollbackTo') || '回退到此版本'}
                          >
                            {rollingBack === v.versionId ? '…' : t('project.rollbackTo') || '回退'}
                          </button>
                          {/* Fork */}
                          {forking !== v.versionId ? (
                            <button
                              className="btn btn-secondary"
                              style={{
                                padding: '3px 7px',
                                fontSize: '0.7rem',
                                color: '#8b5cf6',
                                borderColor: '#8b5cf644',
                              }}
                              onClick={() => {
                                setForking(v.versionId);
                                setForkLabel('');
                                setForkPrompt('');
                              }}
                              title={t('project.forkFrom') || '分叉'}
                            >
                              {t('project.forkFrom') || '分叉'}
                            </button>
                          ) : (
                            /* Fork 输入内联 */
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 4,
                                padding: 4,
                                background: 'rgba(0,0,0,0.15)',
                                borderRadius: 4,
                                width: 180,
                              }}
                            >
                              <input
                                type="text"
                                className="prompt-textarea"
                                style={{
                                  padding: '3px 6px',
                                  fontSize: '0.7rem',
                                  minHeight: 0,
                                }}
                                placeholder={t('project.forkLabelPlaceholder') || '新分支标签'}
                                value={forkLabel}
                                onChange={(e) => setForkLabel(e.target.value)}
                                autoFocus
                              />
                              <textarea
                                className="prompt-textarea"
                                style={{
                                  padding: '3px 6px',
                                  fontSize: '0.7rem',
                                  minHeight: 32,
                                  resize: 'none',
                                }}
                                placeholder={t('project.forkPromptPlaceholder') || '分叉说明（可选）'}
                                value={forkPrompt}
                                onChange={(e) => setForkPrompt(e.target.value)}
                                rows={2}
                              />
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button
                                  className="btn btn-primary"
                                  style={{
                                    padding: '3px 8px',
                                    fontSize: '0.7rem',
                                    flex: 1,
                                  }}
                                  onClick={() => handleFork(v)}
                                  disabled={!forkLabel.trim() && !forkPrompt.trim()}
                                >
                                  {t('common.confirm') || '确认'}
                                </button>
                                <button
                                  className="btn btn-secondary"
                                  style={{ padding: '3px 8px', fontSize: '0.7rem' }}
                                  onClick={() => setForking(null)}
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        /* 当前版本：只有 diff（与上个版本比较） */
                        versions.length > 1 && (
                          <button
                            className="btn btn-secondary"
                            style={{ padding: '3px 7px', fontSize: '0.7rem' }}
                            onClick={() => handleDiff(v.versionId)}
                            title={t('project.versionDiff')}
                          >
                            {showDiff === v.versionId ? '✕' : t('project.versionDiff')}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Diff 展示 */}
                  {showDiff === v.versionId && diffData && (
                    <div
                      style={{
                        marginTop: 4,
                        marginLeft: 10,
                        padding: 10,
                        background: 'rgba(0,0,0,0.2)',
                        borderRadius: 'var(--radius)',
                        fontSize: '0.75rem',
                        maxHeight: 160,
                        overflowY: 'auto',
                      }}
                    >
                      <div style={{ fontWeight: 600, marginBottom: 6, fontSize: '0.8rem' }}>
                        {diffData.from.versionLabel} → {diffData.to.versionLabel}
                      </div>
                      {diffEntries.length === 0 ? (
                        <div style={{ color: 'var(--color-text-secondary)' }}>
                          {t('project.noDiff')}
                        </div>
                      ) : (
                        diffEntries.map(([key, value]) => (
                          <div key={key} style={{ marginBottom: 4 }}>
                            <div
                              style={{
                                color: 'var(--color-primary)',
                                fontWeight: 600,
                                marginBottom: 1,
                                fontSize: '0.7rem',
                                textTransform: 'uppercase',
                              }}
                            >
                              {key}
                            </div>
                            <div
                              style={{
                                color: 'var(--color-text-secondary)',
                                paddingLeft: 6,
                                borderLeft: '2px solid var(--color-border)',
                                fontSize: '0.7rem',
                                wordBreak: 'break-all',
                              }}
                            >
                              {typeof value.to === 'object'
                                ? JSON.stringify(value.to).slice(0, 200)
                                : String(value.to).slice(0, 200)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 创建新版本 */}
          <div
            style={{
              borderTop: '1px solid var(--color-border)',
              paddingTop: 12,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 8, fontSize: '0.9rem' }}>
              {t('project.createVersion')}
            </div>
            <textarea
              className="prompt-textarea"
              style={{ minHeight: 60, fontSize: '0.8rem', marginBottom: 8 }}
              placeholder={t('project.versionPromptPlaceholder')}
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
            />
                      {/* Module selector chips */}
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--color-text-secondary)', marginBottom: 6 }}>
              Target modules (optional):
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {ALL_MODULES.map(m => {
                const selected = selectedModules.includes(m);
                const color = MODULE_COLORS[m] ?? '#888';
                return (
                  <span
                    key={m}
                    onClick={() => {
                      setSelectedModules(prev =>
                        prev.includes(m)
                          ? prev.filter(x => x !== m)
                          : [...prev, m]
                      );
                    }}
                    style={{
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      padding: '3px 8px',
                      fontSize: '0.7rem',
                      borderRadius: 12,
                      background: selected ? color : (color + '15'),
                      color: selected ? '#fff' : color,
                      border: `1px solid ${selected ? color : (color + '40')}`,
                      lineHeight: '1.3',
                      fontWeight: selected ? 600 : 400,
                      transition: 'all 0.15s',
                      userSelect: 'none',
                    }}
                  >
                    {m}
                    {selected && <span style={{ fontSize: '0.6rem' }}>✕</span>}
                  </span>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                className="prompt-textarea"
                style={{
                  flex: 1,
                  minHeight: 0,
                  padding: '8px 12px',
                  fontSize: '0.8rem',
                }}
                placeholder={t('project.versionLabelPlaceholder')}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
              <button
                className="btn btn-primary"
                style={{ padding: '8px 16px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                onClick={handleCreate}
                disabled={creating || !newPrompt.trim()}
              >
                {creating ? t('prompt.generating') : t('project.createVersion')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
