import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { listPublishedProjects } from '../api';
import { ProjectListItem } from '../types';
import BlueprintSVG from './industrial/BlueprintSVG';

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function truncate(text: string, max: number): string {
  if (!text) return '';
  return text.length > max ? text.slice(0, max) + '…' : text;
}

function getInitial(title: string): string {
  return (title || '?').charAt(0).toUpperCase();
}

const colors = [
  'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
  'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
  'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
  'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
  'linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)',
  'linear-gradient(135deg, #fccb90 0%, #d57eeb 100%)',
  'linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)',
];

function placeholderColor(title: string): string {
  let hash = 0;
  const s = title || 'default';
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    maxWidth: 1200,
    margin: '0 auto',
    padding: '40px 24px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    color: '#1a1a2e',
    margin: 0,
  },
  subtitle: {
    fontSize: 15,
    color: '#6b7280',
    marginTop: 6,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: 20,
  },
  card: {
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    overflow: 'hidden',
    background: '#fff',
    transition: 'box-shadow 0.25s ease, transform 0.25s ease',
    cursor: 'pointer',
    textDecoration: 'none',
    color: 'inherit',
    display: 'flex',
    flexDirection: 'column',
  },
  cover: {
    width: '100%',
    height: 200,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 56,
    fontWeight: 700,
    color: '#fff',
    userSelect: 'none',
    flexShrink: 0,
  },
  coverImg: {
    width: '100%',
    height: 200,
    objectFit: 'cover',
    display: 'block',
    flexShrink: 0,
  },
  body: {
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 600,
    color: '#1a1a2e',
    margin: 0,
    lineHeight: 1.3,
  },
  author: {
    fontSize: 13,
    color: '#6b7280',
    margin: 0,
  },
  tagsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    display: 'inline-block',
    padding: '2px 10px',
    fontSize: 11,
    fontWeight: 500,
    color: '#6366f1',
    background: '#eef2ff',
    borderRadius: 999,
    lineHeight: '20px',
  },
  prompt: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 1.5,
    margin: 0,
    flex: 1,
  },
  date: {
    fontSize: 12,
    color: '#9ca3af',
    margin: 0,
  },
  loading: {
    textAlign: 'center' as const,
    padding: '60px 0',
    color: '#6b7280',
    fontSize: 16,
  },
  empty: {
    textAlign: 'center' as const,
    padding: '80px 0',
    color: '#9ca3af',
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    margin: 0,
  },
  error: {
    textAlign: 'center' as const,
    padding: '60px 0',
    color: '#ef4444',
  },
  retryBtn: {
    marginTop: 16,
    padding: '10px 28px',
    fontSize: 14,
    fontWeight: 600,
    color: '#fff',
    background: '#6366f1',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
  },
};

function Community() {
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listPublishedProjects();
      setProjects(data);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '加载失败';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  if (loading) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.loading}>正在加载公开项目…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.error}>
          <p style={{ margin: 0, fontSize: 16 }}>{error}</p>
          <button style={styles.retryBtn} onClick={fetchProjects}>
            重新加载
          </button>
        </div>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.header}>
          <h1 style={styles.title}>社区画廊</h1>
          <p style={styles.subtitle}>探索来自其他用户的公开项目</p>
        </div>
        <div style={styles.empty}>
          <div style={styles.emptyIcon}>🏗️</div>
          <p style={styles.emptyText}>还没有公开项目，去创建一个吧！</p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.wrapper}>
      <div style={styles.header}>
        <h1 style={styles.title}>社区画廊</h1>
        <p style={styles.subtitle}>探索来自其他用户的公开项目</p>
      </div>

      <div style={styles.grid}>
        {projects.map((project) => {
          const linkTo = `/project/${project.id}`;
          const initial = getInitial(project.title);
          const gradient = placeholderColor(project.title);

          return (
            <Link
              key={project.id}
              to={linkTo}
              style={styles.card}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 8px 30px rgba(0,0,0,0.12)';
                e.currentTarget.style.transform = 'translateY(-4px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              {project.coverImage ? (
                <img
                  src={project.coverImage}
                  alt={project.title}
                  style={styles.coverImg}
                />
              ) : project.mechPreview && project.mechPreview.components.length > 0 ? (
                <div style={{ ...styles.cover, background: '#0f172a', overflow: 'hidden' }}>
                  <BlueprintSVG components={project.mechPreview.components} enclosure={project.mechPreview.enclosure} thumbnail />
                </div>
              ) : (
                <div style={{ ...styles.cover, background: gradient }}>
                  {initial}
                </div>
              )}

              <div style={styles.body}>
                <h3 style={styles.cardTitle}>{project.title || '未命名项目'}</h3>
                <p style={styles.author}>{project.authorName || '匿名'}</p>

                {project.tags && project.tags.length > 0 && (
                  <div style={styles.tagsRow}>
                    {project.tags.map((tag) => (
                      <span key={tag} style={styles.tag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <p style={styles.prompt}>
                  {truncate(project.prompt, 80)}
                </p>

                <p style={styles.date}>
                  发布 {formatDate(project.publishedAt || project.createdAt)}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default Community;
