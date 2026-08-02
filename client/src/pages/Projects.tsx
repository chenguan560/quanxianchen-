import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { listProjects, deleteProject } from '../api';
import type { ProjectsListResponse } from '../types';
import BlueprintSVG from '../components/industrial/BlueprintSVG';

/* ── Tiny helpers ──────────────────────────────────── */
const PROJECT_TYPE_ICONS: Record<string, string> = {
  '轻量版': '⚡',
  '标准版': '🔧',
  '专业版': '🚀',
};
function getTypeIcon(label?: string | null): string {
  if (!label) return '📄';
  return PROJECT_TYPE_ICONS[label] || '📄';
}

function getTypeClass(label?: string | null): string {
  if (!label) return '';
  if (label.includes('轻量')) return 'card-accent--light';
  if (label.includes('标准')) return 'card-accent--standard';
  if (label.includes('专业')) return 'card-accent--pro';
  return '';
}

/* ── Skeleton card (loading placeholder) ───────────── */
function SkeletonCard() {
  return (
    <div className="project-card project-card--skeleton" aria-hidden="true">
      <div className="project-card__body">
        <div className="skeleton-line skeleton-line--title" />
        <div className="skeleton-line skeleton-line--text" />
        <div className="skeleton-line skeleton-line--text short" />
        <div className="project-card__meta">
          <span className="skeleton-line skeleton-line--badge" />
          <span className="skeleton-line skeleton-line--badge" />
        </div>
      </div>
    </div>
  );
}

/* ── Empty state ───────────────────────────────────── */
function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="projects-page__empty">
      <div className="empty-illustration">
        <svg width="120" height="120" viewBox="0 0 120 120" fill="none">
          <rect x="20" y="30" width="80" height="60" rx="8" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" fill="none" opacity="0.3" />
          <circle cx="60" cy="60" r="16" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.2" />
          <path d="M54 60l4 4 8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.3" />
          <rect x="35" y="42" width="50" height="6" rx="3" fill="currentColor" opacity="0.08" />
          <rect x="35" y="54" width="30" height="6" rx="3" fill="currentColor" opacity="0.06" />
          <rect x="35" y="66" width="40" height="6" rx="3" fill="currentColor" opacity="0.06" />
        </svg>
      </div>
      <h3 className="empty-title">还没有项目</h3>
      <p className="empty-desc">描述您的硬件需求，AI 将为您生成设计方案</p>
      <button className="btn btn--primary btn--lg" onClick={onCreate}>
        ✨ 创建第一个项目
      </button>
    </div>
  );
}

/* ── Main component ────────────────────────────────── */
export default function Projects() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectsListResponse['projects']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    loadProjects();
  }, []);

  async function loadProjects() {
    setLoading(true);
    setError(null);
    try {
      const data = await listProjects();
      setProjects(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err.message || 'Failed to delete project');
    }
  }

  /* ── Filtered & sorted list ──────────────────────── */
  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let list = projects;
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.prompt && p.prompt.toLowerCase().includes(q)),
      );
    }
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [projects, searchQuery]);

  const recentProjects = filtered.slice(0, 6);

  return (
    <div className="projects-page">
      {/* ── Header ──────────────────────────────────── */}
      <div className="projects-page__header">
        <Link to="/" className="btn btn--ghost btn--icon">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          返回首页
        </Link>
        <div className="header-title-group">
          <h1>项目列表</h1>
          <span className="header-count">{projects.length} 个项目</span>
        </div>
        <div className="header-actions">
          <button
            className={`btn btn--icon-only ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => setViewMode('grid')}
            title="卡片视图"
            aria-label="卡片视图"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="1" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
              <rect x="9" y="1" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
              <rect x="1" y="9" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
              <rect x="9" y="9" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
          <button
            className={`btn btn--icon-only ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => setViewMode('list')}
            title="列表视图"
            aria-label="列表视图"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="1" y="1" width="14" height="4" rx="1" stroke="currentColor" strokeWidth="1.5" />
              <rect x="1" y="7" width="14" height="4" rx="1" stroke="currentColor" strokeWidth="1.5" />
              <rect x="1" y="13" width="14" height="2" rx="1" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Search bar ──────────────────────────────── */}
      <div className="projects-toolbar">
        <div className="search-shell">
          <svg className="search-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            className="search-input"
            type="text"
            placeholder="搜索项目标题或描述…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="search-clear" onClick={() => setSearchQuery('')} aria-label="清除搜索">
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ── Error ───────────────────────────────────── */}
      {error && (
        <div className="projects-page__error">
          <span>{error}</span>
          <button onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {/* ── Loading skeleton ────────────────────────── */}
      {loading && (
        <div className="projects-page__content">
          <section className="projects-section">
            <div className="section-header">
              <h2>最近更新</h2>
            </div>
            <div className="project-cards">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ── Empty ───────────────────────────────────── */}
      {!loading && filtered.length === 0 && (
        <>
          {searchQuery ? (
            <div className="projects-page__empty projects-page__empty--search">
              <div className="empty-illustration">
                <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
                  <circle cx="36" cy="36" r="18" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" fill="none" opacity="0.2" />
                  <path d="M50 50l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.2" />
                </svg>
              </div>
              <h3 className="empty-title">没有匹配的项目</h3>
              <p className="empty-desc">尝试其他关键词搜索</p>
              <button className="btn btn--secondary" onClick={() => setSearchQuery('')}>
                清除搜索
              </button>
            </div>
          ) : (
            <EmptyState onCreate={() => navigate('/')} />
          )}
        </>
      )}

      {/* ── Project list ────────────────────────────── */}
      {!loading && filtered.length > 0 && (
        <div className="projects-page__content">
          {/* Recent cards */}
          <section className="projects-section">
            <div className="section-header">
              <h2>{searchQuery ? `搜索结果 (${filtered.length})` : '最近更新'}</h2>
              {!searchQuery && projects.length > 6 && (
                <span className="section-sub">最近 6 个项目</span>
              )}
            </div>
            <div className={`project-cards ${viewMode === 'list' ? 'project-cards--list' : ''}`}>
              {(viewMode === 'grid' ? recentProjects : filtered).map((project) => (
                <div
                  key={project.id}
                  className={`project-card ${getTypeClass(project.currentVersionLabel)}`}
                  onClick={() => navigate(`/project/${project.id}`)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') navigate(`/project/${project.id}`);
                  }}
                  role="button"
                  aria-label={`打开项目 ${project.title}`}
                >
                  <div className="project-card__accent" />
                  <button
                    className="project-card__delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(project.id);
                    }}
                    title="删除项目"
                    aria-label="删除项目"
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path d="M2 4h10M4.5 4V2.5a1 1 0 011-1h3a1 1 0 011 1V4M3 4v7.5a1 1 0 001 1h6a1 1 0 001-1V4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M5.5 6.5v4M8.5 6.5v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                    </svg>
                  </button>
                  <div className="project-card__icon">
                    {project.mechPreview && project.mechPreview.components.length > 0 ? (
                      <BlueprintSVG components={project.mechPreview.components} enclosure={project.mechPreview.enclosure} thumbnail />
                    ) : (
                      getTypeIcon(project.currentVersionLabel)
                    )}
                  </div>
                  <div className="project-card__body">
                    <h3 className="project-card__title">{project.title}</h3>
                    <p className="project-card__prompt">
                      {project.prompt && project.prompt.length > 100
                        ? project.prompt.slice(0, 100) + '…'
                        : project.prompt}
                    </p>
                    <div className="project-card__meta">
                      <span className="project-card__date">
                        {new Date(project.createdAt).toLocaleDateString('zh-CN', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      <span className={`project-card__versions ${project.versionCount > 0 ? 'has-versions' : ''}`}>
                        {project.versionCount} 个版本
                      </span>
                      {project.currentVersionLabel && (
                        <span className={`project-card__label ${getTypeClass(project.currentVersionLabel)}`}>
                          {project.currentVersionLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Full table (only in grid mode & when search is empty) */}
          {viewMode === 'grid' && !searchQuery && projects.length > 6 && (
            <section className="projects-section">
              <div className="section-header">
                <h2>全部项目</h2>
                <span className="section-sub">{projects.length} 个项目</span>
              </div>
              <div className="projects-table-wrap">
                <table className="projects-table">
                  <thead>
                    <tr>
                      <th>项目名称</th>
                      <th>创建时间</th>
                      <th>版本</th>
                      <th>类型</th>
                      <th className="th-actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {projects.slice(6).map((project) => (
                      <tr
                        key={project.id}
                        className="projects-table__row"
                        onClick={() => navigate(`/project/${project.id}`)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') navigate(`/project/${project.id}`);
                        }}
                      >
                        <td className="projects-table__title-cell">
                          <span className="projects-table__icon">{getTypeIcon(project.currentVersionLabel)}</span>
                          <div>
                            <div className="projects-table__title">{project.title}</div>
                            {project.prompt && (
                              <div className="projects-table__prompt">
                                {project.prompt.length > 60
                                  ? project.prompt.slice(0, 60) + '…'
                                  : project.prompt}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="projects-table__date">
                          {new Date(project.createdAt).toLocaleDateString('zh-CN', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="projects-table__versions">
                          <span className="version-pill">{project.versionCount}</span>
                        </td>
                        <td className="projects-table__label-cell">
                          {project.currentVersionLabel ? (
                            <span className={`project-card__label ${getTypeClass(project.currentVersionLabel)}`}>
                              {project.currentVersionLabel}
                            </span>
                          ) : (
                            <span className="label-none">—</span>
                          )}
                        </td>
                        <td>
                          <button
                            className="projects-table__delete"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(project.id);
                            }}
                            title="删除项目"
                            aria-label="删除项目"
                          >
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                              <path d="M2 4h10M4.5 4V2.5a1 1 0 011-1h3a1 1 0 011 1V4M3 4v7.5a1 1 0 001 1h6a1 1 0 001-1V4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                              <path d="M5.5 6.5v4M8.5 6.5v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ── List view items ────────────────────────── */}
          {viewMode === 'list' && !searchQuery && projects.length > 6 && (
            <section className="projects-section">
              <div className="section-header">
                <h2>全部项目 ({projects.length})</h2>
              </div>
              <div className="projects-table-wrap">
                <table className="projects-table">
                  <thead>
                    <tr>
                      <th>项目名称</th>
                      <th>创建时间</th>
                      <th>版本</th>
                      <th>类型</th>
                      <th className="th-actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((project) => (
                      <tr
                        key={project.id}
                        className="projects-table__row"
                        onClick={() => navigate(`/project/${project.id}`)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') navigate(`/project/${project.id}`);
                        }}
                      >
                        <td className="projects-table__title-cell">
                          <span className="projects-table__icon">{getTypeIcon(project.currentVersionLabel)}</span>
                          <div>
                            <div className="projects-table__title">{project.title}</div>
                            {project.prompt && (
                              <div className="projects-table__prompt">
                                {project.prompt.length > 60
                                  ? project.prompt.slice(0, 60) + '…'
                                  : project.prompt}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="projects-table__date">
                          {new Date(project.createdAt).toLocaleDateString('zh-CN', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="projects-table__versions">
                          <span className="version-pill">{project.versionCount}</span>
                        </td>
                        <td className="projects-table__label-cell">
                          {project.currentVersionLabel ? (
                            <span className={`project-card__label ${getTypeClass(project.currentVersionLabel)}`}>
                              {project.currentVersionLabel}
                            </span>
                          ) : (
                            <span className="label-none">—</span>
                          )}
                        </td>
                        <td>
                          <button
                            className="projects-table__delete"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(project.id);
                            }}
                            title="删除项目"
                            aria-label="删除项目"
                          >
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                              <path d="M2 4h10M4.5 4V2.5a1 1 0 011-1h3a1 1 0 011 1V4M3 4v7.5a1 1 0 001 1h6a1 1 0 001-1V4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                              <path d="M5.5 6.5v4M8.5 6.5v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ── Delete confirmation modal ────────────────── */}
      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2 className="modal__title">删除项目</h2>
            <p className="modal__text">
              确定要删除此项目吗？该操作无法撤销。
            </p>
            <div className="modal__actions">
              <button className="btn btn--secondary" onClick={() => setDeleteTarget(null)}>
                取消
              </button>
              <button className="btn btn--danger" onClick={() => handleDelete(deleteTarget)}>
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
