// ============================================================
// InfoTab — 电路仿真项目信息展示（只读）
// ============================================================

import { useTranslation } from 'react-i18next';
import type { CircuitSimProject } from '../../types';

interface InfoTabProps {
  project: CircuitSimProject;
}

export default function InfoTab({ project }: InfoTabProps) {
  const { t } = useTranslation();

  const lastConclusion =
    project.analysis.length > 0
      ? project.analysis[project.analysis.length - 1].conclusion
      : undefined;

  return (
    <div className="info-tab">
      {/* 项目标题与描述 */}
      <div className="info-section">
        <h2>{project.title}</h2>
        {project.description && (
          <p className="info-description">{project.description}</p>
        )}
      </div>

      {/* 信息概览 */}
      <div className="info-section">
        <h3>{t('circuitsim.info.summary', '概要')}</h3>
        <p className="info-summary">{project.info.summary}</p>

        <dl className="info-dl">
          <dt>{t('circuitsim.info.circuitType', '电路类型')}</dt>
          <dd>{project.info.circuitType}</dd>

          <dt>{t('circuitsim.info.difficulty', '难度')}</dt>
          <dd>
            <span
              className={`difficulty-badge difficulty-${project.info.difficulty}`}
            >
              {t(
                `circuitsim.info.difficulty_${project.info.difficulty}`,
                project.info.difficulty,
              )}
            </span>
          </dd>

          <dt>{t('circuitsim.info.estimatedTime', '预计时间')}</dt>
          <dd>{project.info.estimatedTime}</dd>

          <dt>{t('circuitsim.info.createdAt', '创建时间')}</dt>
          <dd>{new Date(project.createdAt).toLocaleString()}</dd>
        </dl>
      </div>

      {/* 标签 */}
      {project.info.tags.length > 0 && (
        <div className="info-section">
          <h3>{t('circuitsim.info.tags', '标签')}</h3>
          <div className="tags-row">
            {project.info.tags.map((tag, i) => (
              <span key={i} className="info-tag">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 最近一次仿真分析结论 */}
      {lastConclusion && (
        <div className="info-section">
          <h3>{t('circuitsim.info.analysis', '仿真分析')}</h3>
          <div className="analysis-badge">{lastConclusion}</div>
        </div>
      )}
    </div>
  );
}
