// ============================================================
// AnalysisTab — 仿真分析结果
// ============================================================

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SimAnalysis } from '../../../../shared/circuitsim-types';
import { useToast } from '../Toast';
import { IconEmoji } from '../icons/IconEmoji';

interface AnalysisTabProps {
  analyses: SimAnalysis[];
  onRunAnalysis: (type: string) => Promise<void>;
  analysisLoading: string | null;
  projectId: string;
}

export default function AnalysisTab({ analyses, onRunAnalysis, analysisLoading, projectId }: AnalysisTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [selectedAnalysis, setSelectedAnalysis] = useState<string>('tran');

  const analysisTypes = [
    { key: 'tran', label: t('circuitsim.analysis.typeTran', '瞬态分析') },
    { key: 'ac', label: t('circuitsim.analysis.typeAc', 'AC 分析') },
    { key: 'dc', label: t('circuitsim.analysis.typeDc', 'DC 分析') },
    { key: 'op', label: t('circuitsim.analysis.typeOp', '工作点分析') },
  ];

  const isRunning = analysisLoading !== null;

  const handleRun = async () => {
    try {
      await onRunAnalysis(selectedAnalysis);
      showToast(t('circuitsim.analysis.runSuccess', '分析完成'), 'success');
    } catch {
      showToast(t('circuitsim.analysis.runFailed', '分析失败'), 'error');
    }
  };

  /** 根据 SimAnalysis.type 匹配 UI 标签 */
  const getAnalysisBadgeLabel = (type: string) => {
    const matched = analysisTypes.find(at => at.key === type);
    if (matched) return matched.label;
    // 尝试映射 API 返回的类型名（如 transient -> tran）
    const reverseMap: Record<string, string> = {
      transient: 'tran',
      noise: 'noise',
      sweep: 'sweep',
    };
    const mappedKey = reverseMap[type] ?? type;
    return analysisTypes.find(at => at.key === mappedKey)?.label ?? type;
  };

  /** 推断分析状态 */
  const getAnalysisStatus = (analysis: SimAnalysis): 'running' | 'completed' | 'pending' => {
    if (analysisLoading === analysis.id) return 'running';
    if (analysis.data && analysis.data.length > 0) return 'completed';
    return 'pending';
  };

  return (
    <div className="circuitsim-tab-content analysis-tab">
      <h2>{t('circuitsim.analysis.title', '仿真分析')}</h2>

      <div className="analysis-controls">
        <div className="analysis-type-selector">
          {analysisTypes.map(at => (
            <button
              key={at.key}
              className={`analysis-type-btn${selectedAnalysis === at.key ? ' active' : ''}`}
              onClick={() => setSelectedAnalysis(at.key)}
            >
              {at.label}
            </button>
          ))}
        </div>
        <button
          className="btn-run-analysis"
          onClick={handleRun}
          disabled={isRunning}
        >
          {isRunning ? (
            <>
              <span className="spinner-small" />
              {t('circuitsim.analysis.running', '运行中...')}
            </>
          ) : (
            t('circuitsim.analysis.run', '运行分析')
          )}
        </button>
      </div>

      <h3>{t('circuitsim.analysis.historyTitle', '历史分析结果')}</h3>
      {!analyses || analyses.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><IconEmoji name="chart" /></div>
          <h3>{t('circuitsim.analysis.noResults', '暂无分析结果')}</h3>
          <p>{t('circuitsim.analysis.noResultsHint', '选择分析类型并点击"运行分析"开始仿真。')}</p>
        </div>
      ) : (
        <div className="analysis-results-list">
          {[...analyses].reverse().map((analysis, idx) => {
            const status = getAnalysisStatus(analysis);
            return (
              <div key={analysis.id ?? idx} className="analysis-result-card">
                <div className="analysis-result-header">
                  <span className="analysis-type-badge">
                    {getAnalysisBadgeLabel(analysis.type)}
                  </span>
                  <span className="analysis-probes">
                    {analysis.probes?.length > 0 && (
                      <span>{t('circuitsim.analysis.probes', '探针')}: {analysis.probes.join(', ')}</span>
                    )}
                  </span>
                  <span className={`analysis-status status-${status}`}>
                    {status === 'completed'
                      ? t('circuitsim.analysis.statusCompleted', '完成')
                      : status === 'running'
                      ? t('circuitsim.analysis.statusRunning', '运行中')
                      : t('circuitsim.analysis.statusPending', '待运行')}
                  </span>
                </div>

                {/* 分析参数 */}
                {analysis.parameters && Object.keys(analysis.parameters).length > 0 && (
                  <div className="analysis-parameters">
                    <strong>{t('circuitsim.analysis.parameters', '参数')}:</strong>{' '}
                    {Object.entries(analysis.parameters).map(([key, val]) => (
                      <span key={key} className="param-tag">{key}={String(val)}</span>
                    ))}
                  </div>
                )}

                {/* 分析描述 */}
                {analysis.description && (
                  <p className="analysis-description">{analysis.description}</p>
                )}

                {/* 数据波形摘要 */}
                {analysis.data && analysis.data.length > 0 && (
                  <div className="analysis-data-summary">
                    {analysis.data.map((series, sIdx) => (
                      <div key={sIdx} className="data-series-info">
                        <span className="series-label" style={{ color: series.color ?? 'var(--color-primary)' }}>
                          {series.label}
                        </span>
                        <span className="series-unit">{series.unit}</span>
                        <span className="series-points">
                          {series.x?.length ?? 0} {t('circuitsim.analysis.points', '个采样点')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* 分析结论 */}
                {analysis.conclusion && (
                  <div className="analysis-conclusion">
                    <strong>{t('circuitsim.analysis.conclusion', '分析结论')}:</strong>
                    <p>{analysis.conclusion}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
