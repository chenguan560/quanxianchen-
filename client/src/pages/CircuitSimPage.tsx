// ============================================================
// CircuitSimPage — 电路仿真项目页面
// 路由: /circuitsim/:projectId
// 布局: 左侧 ChatPanel | 右侧 Navbar + TabContent
// ============================================================

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getCircuitSimProject,
  runCircuitSimAnalysis,
  chatWithCircuitSim,
} from '../api';
import type {
  CircuitSimProject,
  CircuitSimTab,
  ChatMessage,
} from '../types';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/Toast';
import CircuitSimChatPanel from '../components/circuitsim/CircuitSimChatPanel';

// ===== Tab 子组件 =====
import InfoTab from '../components/circuitsim/InfoTab';
import SchematicTab from '../components/circuitsim/SchematicTab';
import ComponentsTab from '../components/circuitsim/ComponentsTab';
import AnalysisTab from '../components/circuitsim/AnalysisTab';
import NetlistTab from '../components/circuitsim/NetlistTab';
import CircuitSimNavbar from '../components/circuitsim/CircuitSimNavbar';

// ============================================================
// Page Component
// ============================================================
const CircuitSimPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [project, setProject] = useState<CircuitSimProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CircuitSimTab>('info');
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState<string | null>(null);
  const { showToast } = useToast();

  /** Load project from API */
  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getCircuitSimProject(projectId);
      setProject(data);
    } catch (err: any) {
      const msg: string = err?.message || '';
      setError(
        /not found/i.test(msg)
          ? t('circuitsim.noSimData', '该项目暂无电路仿真数据，请返回项目详情页生成电路仿真')
          : msg || t('circuitsim.loadError', '无法加载电路仿真项目'),
      );
    } finally {
      setLoading(false);
    }
  }, [projectId, t]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  /** 后退到首页 */
  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  /** 运行仿真分析 */
  const handleRunAnalysis = useCallback(
    async (analysisType: string, params?: Record<string, unknown>) => {
      if (!project) return;
      setAnalysisLoading(analysisType);
      try {
        const result = await runCircuitSimAnalysis(project.id, analysisType, params);
        setProject((prev) => {
          if (!prev) return prev;
          const existing = prev.analysis.filter((a) => a.id !== result.id);
          return { ...prev, analysis: [...existing, result] };
        });
        showToast(t('circuitsim.analysisSuccess', '分析完成'), 'success');
      } catch (err: any) {
        showToast(err.message || t('circuitsim.analysisFailed', '分析失败'), 'error');
      } finally {
        setAnalysisLoading(null);
      }
    },
    [project, t],
  );

  /** 聊天回调 - 修改项目 */
  const handleChatReply = useCallback(
    async (_message: string, _history?: { role: string; text: string }[]) => {
      // ChatPanel internally calls chatWithCircuitSim
      // After changes, we reload the project
      if (projectId) {
        try {
          const updated = await getCircuitSimProject(projectId);
          setProject(updated);
        } catch {
          // silent
        }
      }
    },
    [projectId],
  );

  /** Tab 内嵌页面内容计数 */
  const tabCount = useMemo(
    () => ({
      info: 0,
      schematic: project?.schematic.nodes.length ?? 0,
      components: project?.components.length ?? 0,
      analysis: project?.analysis.length ?? 0,
      netlist: project?.netlist ? 1 : 0,
    }),
    [project],
  );

  /** 渲染当前 Tab 内容 */
  const renderTabContent = useCallback(() => {
    if (!project) return null;
    switch (activeTab) {
      case 'info':
        return <InfoTab project={project} />;
      case 'schematic':
        return (
          <SchematicTab
            schematic={project.schematic}
            onRunAnalysis={handleRunAnalysis}
            analysisLoading={analysisLoading}
          />
        );
      case 'components':
        return <ComponentsTab components={project.components} />;
      case 'analysis':
        return (
          <AnalysisTab
            analyses={project.analysis}
            onRunAnalysis={handleRunAnalysis}
            analysisLoading={analysisLoading}
            projectId={project.id}
          />
        );
      case 'netlist':
        return <NetlistTab netlist={project.netlist} />;
      default:
        return null;
    }
  }, [activeTab, project, handleRunAnalysis, analysisLoading]);

  // ============================
  // 加载中
  // ============================
  if (loading) {
    return (
      <div className="circuitsim-loading">
        <div className="spinner" />
        <p>{t('circuitsim.loading', '正在加载电路项目...')}</p>
      </div>
    );
  }

  // ============================
  // 错误 / 不存在
  // ============================
  if (error || !project) {
    return (
      <div className="circuitsim-loading">
        <div className="error-message">{error || t('circuitsim.notFound', '项目不存在')}</div>
        <button className="btn btn-primary" onClick={handleBack}>
          {t('common.backToHome', '返回首页')}
        </button>
      </div>
    );
  }

  // ============================
  // 主布局
  // ============================
  return (
    <div className="circuitsim-theme">
      <div className="circuitsim-layout">
        {/* 左侧聊天面板 */}
        <div className={`circuitsim-chat${chatCollapsed ? ' collapsed' : ''}`}>
          <CircuitSimChatPanel
            onCollapse={() => setChatCollapsed(true)}
            chatApi={async (message: string, history: ChatMessage[]) => {
              const result = await chatWithCircuitSim(project.id, message, history);
              return result;
            }}
          />
        </div>

        {/* 右侧内容区 */}
        <div className="circuitsim-content">
          <CircuitSimNavbar
            projectTitle={project.title}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onToggleChat={() => setChatCollapsed((c) => !c)}
            onBack={handleBack}
            tabCount={tabCount}
          />
          <div className="circuitsim-content-area">{renderTabContent()}</div>
        </div>

        {/* 折叠/展开聊天按钮 */}
        <button
          className="chat-toggle-btn"
          onClick={() => setChatCollapsed((c) => !c)}
          title={chatCollapsed ? '展开聊天' : '收起聊天'}
        >
          {chatCollapsed ? '💬' : '✕'}
        </button>
      </div>
    </div>
  );
};

export default CircuitSimPage;
