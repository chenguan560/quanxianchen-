import type {
  GenerateResponse,
  ProjectsListResponse,
  ProjectListItem,
  ProjectResponse,
  HardwareProject,
  VersionListResponse,
  VersionDiffResponse,
  VersionRollbackResponse,
  AppSettings,
  SettingsResponse,
  ChatResponse,
  ChatMessage,
  ModificationResult,
  CircuitSimProject,
  SimAnalysis,
  CircuitSimChatResponse,
  AmazonThreadResult,
} from './types';

const TOKEN_KEY = 'hardwareforge-token';
const USER_KEY = 'hardwareforge-user';

export const API_BASE = '/api';

/** 从 localStorage 读取登录 token，作为 Bearer header */
function authHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

/**
 * 401 统一引导：清除本地登录态并跳转登录页（携带回跳地址）。
 * 登录/注册/回调页自身不做跳转，避免登录失败等场景循环刷新。
 */
function redirectToLogin(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // 隐私模式/禁用存储时忽略
  }
  const { pathname, search } = window.location;
  if (pathname === '/login' || pathname === '/register' || pathname === '/auth/callback') return;
  const redirect = encodeURIComponent(pathname + search);
  window.location.href = `/login?redirect=${redirect}`;
}

/**
 * 统一处理 fetch 响应：
 * 1. 如果 !res.ok，尝试读取 JSON 错误信息，否则使用 statusText
 * 2. 如果 ok，直接解析 JSON 并返回
 * 消除 "Unexpected end of JSON input" 崩溃问题
 */
async function handleResponse<T>(res: Response, context?: string): Promise<T> {
  if (!res.ok) {
    // 会话失效/未登录：统一清登录态并引导登录页，杜绝停留在报错界面
    if (res.status === 401) redirectToLogin();
    let errorMsg: string;
    try {
      const errBody = await res.json();
      errorMsg = errBody.error || errBody.message || res.statusText;
    } catch {
      // 响应体不是 JSON 或为空 → 这才是之前崩溃的真正原因
      errorMsg = res.statusText || `HTTP ${res.status}`;
    }
    throw new Error(context ? `${context}: ${errorMsg}` : errorMsg);
  }

  // res.ok → 正常解析 JSON（带 panic recovery）
  let data: T;
  try {
    data = await res.json();
  } catch {
    // JSON 解析失败 → 返回空结构而非崩溃
    return {} as T;
  }
  return data;
}


export async function generateProject(prompt: string): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ prompt }),
  });

  const data = await handleResponse<GenerateResponse>(res, 'Generation failed');

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Generation failed');
  }

  return data.project;
}


export async function listProjects(): Promise<ProjectsListResponse['projects']> {
  const res = await fetch(`${API_BASE}/projects`);
  const data = await handleResponse<ProjectsListResponse>(res, 'Failed to fetch projects');

  if (!data.success) {
    throw new Error('Failed to fetch projects');
  }

  return data.projects;
}


export async function getProject(id: string): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${id}`);
  const data = await handleResponse<ProjectResponse>(res, 'Project not found');

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Project not found');
  }

  return data.project;
}


export async function updateProjectTitle(id: string, title: string): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${id}/title`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title }),
  });

  const data = await handleResponse<ProjectResponse>(res, 'Failed to update project title');

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to update project title');
  }

  return data.project;
}


export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${id}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  });

  const data = await handleResponse<{ success: boolean; error?: string }>(res, 'Failed to delete project');

  if (!data.success) {
    throw new Error(data.error || 'Failed to delete project');
  }
}

// ===== 社区画廊 API =====


export async function listPublishedProjects(): Promise<ProjectListItem[]> {
  const res = await fetch(`${API_BASE}/projects/published`);
  const data = await handleResponse<ProjectsListResponse>(res, 'Failed to fetch published projects');

  if (!data.success) {
    throw new Error('Failed to fetch published projects');
  }
  return data.projects;
}

// ===== 版本管理 API =====


export async function getVersions(projectId: string): Promise<VersionListResponse['versions']> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/versions`);
  const data = await handleResponse<VersionListResponse>(res, 'Failed to fetch versions');

  if (!data.success) {
    throw new Error(data.error || 'Failed to fetch versions');
  }

  return data.versions;
}


export async function createVersion(
  projectId: string,
  prompt: string,
  label?: string,
  affectedModules?: string[]
): Promise<{ version: HardwareProject['versions'][number]; project: HardwareProject }> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/versions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ prompt, label, affectedModules }),
  });

  const data = await handleResponse<{ success: boolean; error?: string; version: HardwareProject['versions'][number]; project: HardwareProject }>(res, 'Failed to create version');

  if (!data.success) {
    throw new Error(data.error || 'Failed to create version');
  }

  return { version: data.version, project: data.project };
}


export async function switchVersion(
  projectId: string,
  versionId: string
): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/versions/${versionId}/switch`, {
    method: 'POST',
    headers: { ...authHeaders() },
  });

  const data = await handleResponse<ProjectResponse>(res, 'Failed to switch version');

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to switch version');
  }

  return data.project;
}


export async function exportProject(id: string, format: 'json' | 'html' | 'markdown' | 'pdf'): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${id}/export?format=${format}`, {
    headers: { ...authHeaders() },
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (res.status === 401) redirectToLogin();
    if (contentType.includes('application/json')) {
      let errMsg: string;
      try {
        const errData = await res.json();
        errMsg = errData.error || errData.message || `Export failed: ${res.statusText}`;
      } catch {
        errMsg = `Export failed: ${res.statusText}`;
      }
      throw new Error(errMsg);
    }
    throw new Error(`Export failed: ${res.statusText}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const ext = format === 'json' ? 'json' : format === 'html' ? 'html' : format === 'markdown' ? 'md' : 'pdf';
  a.download = `hardwareforge-${id}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ===== 设置 API =====


export async function getSettings(token: string): Promise<AppSettings> {
  const res = await fetch(`${API_BASE}/settings`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await handleResponse<SettingsResponse>(res, 'Failed to fetch settings');

  if (!data.success || !data.settings) {
    throw new Error(data.error || 'Failed to fetch settings');
  }

  return data.settings;
}


export async function updateSettings(
  token: string,
  updates: Partial<AppSettings>
): Promise<AppSettings> {
  const res = await fetch(`${API_BASE}/settings`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });

  const data = await handleResponse<SettingsResponse>(res, 'Failed to update settings');

  if (!data.success || !data.settings) {
    throw new Error(data.error || 'Failed to update settings');
  }

  return data.settings;
}

// ===== 版本 Diff & 快照 =====


export async function diffVersions(
  projectId: string,
  versionId: string
): Promise<VersionDiffResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/versions/${versionId}/diff`);
  const data = await handleResponse<VersionDiffResponse>(res, 'Failed to diff versions');

  if (!data.success) {
    throw new Error(data.error || 'Failed to diff versions');
  }

  return data;
}

/** 创建当前版本的快照（保存一份副本） */

export async function snapshotVersion(
  projectId: string,
  label?: string
): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/snapshot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ label }),
  });

  const data = await handleResponse<ProjectResponse>(res, 'Failed to create snapshot');

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to create snapshot');
  }

  return data.project;
}

// ===== 亚马逊零件搜索 =====

export async function searchAmazonThreads(q: string, limit?: number): Promise<{ results: AmazonThreadResult[] }> {
  const params = new URLSearchParams({ q });
  if (limit) params.set('limit', String(limit));
  const res = await fetch(`${API_BASE}/scrape/amazon-threads?${params}`, {
    headers: authHeaders(),
  });
  return handleResponse<{ results: AmazonThreadResult[] }>(res, 'Amazon search failed');
}

// ===== 部署面板搜索 =====

interface DeploySearchResponse {
  success: boolean;
  results: AmazonThreadResult[];
  source: 'live' | 'fallback';
  error?: string;
}

export async function searchDevOpsParts(q: string): Promise<DeploySearchResponse> {
  const res = await fetch(`${API_BASE}/scrape/deploy/devops?q=${encodeURIComponent(q)}`, {
    headers: authHeaders(),
  });
  return handleResponse<DeploySearchResponse>(res, 'DevOps search failed');
}

export async function searchFirmwareParts(q: string): Promise<DeploySearchResponse> {
  const res = await fetch(`${API_BASE}/scrape/deploy/firmware?q=${encodeURIComponent(q)}`, {
    headers: authHeaders(),
  });
  return handleResponse<DeploySearchResponse>(res, 'Firmware search failed');
}

export async function searchManufacturingParts(q: string): Promise<DeploySearchResponse> {
  const res = await fetch(`${API_BASE}/scrape/deploy/manufacturing?q=${encodeURIComponent(q)}`, {
    headers: authHeaders(),
  });
  return handleResponse<DeploySearchResponse>(res, 'Manufacturing search failed');
}

// ===== 布线增强 =====

export async function enrichWiring(projectId: string): Promise<ModificationResult> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/enrich-wiring`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
  });
  return handleResponse<ModificationResult>(res, 'Enrich wiring failed');
}

// ===== 替代零件图片兜底填充 =====

export interface AlternativeImagesEnrichResponse {
  success: boolean;
  updated: number;
  missing?: number;
  error?: string;
  alternativeComponents?: import('./types').AlternativePart[];
}

export async function enrichAlternativeImages(projectId: string): Promise<AlternativeImagesEnrichResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/alternative-images`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
  });
  return handleResponse<AlternativeImagesEnrichResponse>(res, 'Alternative images enrich failed');
}

// ===== 文档生成 =====

export async function generateDocument(id: string): Promise<string> {
  const res = await fetch(`${API_BASE}/projects/${id}/document`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    if (res.status === 401) redirectToLogin();
    let errMsg: string;
    try {
      const errBody = await res.json();
      errMsg = errBody.error || errBody.message || 'Document generation failed';
    } catch {
      errMsg = 'Document generation failed';
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// ===== 发布 / 取消发布 =====

export async function publishProject(projectId: string): Promise<{ success: boolean; isPublished: boolean; publishedAt?: string; link?: string }> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ isPublished: true }),
  });
  return handleResponse<{ success: boolean; isPublished: boolean; publishedAt?: string; link?: string }>(res, 'Publish failed');
}

export async function unpublishProject(projectId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ isPublished: false }),
  });
  await handleResponse<{ success: boolean }>(res, 'Unpublish failed');
}

// ===== 聊天 & 修改 API =====

export async function sendChatMessage(
  projectId: string,
  message: string,
  messages?: ChatMessage[]
): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ message, messages }),
  });
  return handleResponse<ChatResponse>(res, 'Chat failed');
}

/**
 * 流式聊天：通过 SSE 逐段接收 AI 回复。
 * onEvent 收到的事件：
 *   { delta: string }            — 增量文本（立即追加渲染）
 *   { done: true, source }       — 流结束
 *   { suggestions: [...] }       — 兜底建议（可选）
 * 可传 AbortSignal 取消请求（组件卸载/用户停止）。
 */
export async function streamChatMessage(
  projectId: string,
  message: string,
  messages: ChatMessage[] | undefined,
  onEvent: (evt: { delta?: string; done?: boolean; source?: string; suggestions?: unknown[] }) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ message, messages }),
    signal,
  });

  if (!res.ok || !res.body) {
    if (res.status === 401) redirectToLogin();
    let errText = '';
    try {
      errText = await res.text();
    } catch {
      /* 忽略 */
    }
    throw new Error(errText || `Chat stream failed (HTTP ${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // 按 SSE 事件分隔符（空行）切分
      let sep: number;
      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const raw = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        for (const line of raw.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt && (evt.delta || evt.done || evt.suggestions)) onEvent(evt);
          } catch {
            /* 忽略坏帧 */
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function modifyProject(
  projectId: string,
  message: string,
  mode?: string
): Promise<ModificationResult> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ message, mode }),
  });
  return handleResponse<ModificationResult>(res, 'Modify failed');
}

// ===== CircuitSim API =====

export async function getCircuitSimProject(id: string): Promise<CircuitSimProject> {
  const res = await fetch(`${API_BASE}/circuitsim/${id}`, {
    headers: { ...authHeaders() },
  });
  const json = await handleResponse<{ success: boolean; project: CircuitSimProject }>(res, 'Get circuit sim project failed');
  return json.project;
}

export async function runCircuitSimAnalysis(
  id: string,
  analysisType: string,
  params?: Record<string, unknown>
): Promise<SimAnalysis> {
  const message = `Run ${analysisType} analysis${params ? ' with params: ' + JSON.stringify(params) : ''}`;
  const res = await fetch(`${API_BASE}/circuitsim/${id}/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ message, mode: '标准版' }),
  });
  const json = await handleResponse<{ success: boolean; project: CircuitSimProject }>(res, 'Run analysis failed');
  // 返回最新一条分析结果
  const analyses = json.project.analysis;
  return analyses[analyses.length - 1];
}

export async function chatWithCircuitSim(
  id: string,
  message: string,
  history: ChatMessage[]
): Promise<CircuitSimChatResponse> {
  const res = await fetch(`${API_BASE}/circuitsim/${id}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ message, messages: history }),
  });
  return handleResponse<CircuitSimChatResponse>(res, 'CircuitSim chat failed');
}

// ===== 版本管理 API =====

export async function rollbackToVersion(
  projectId: string,
  versionId: string
): Promise<VersionRollbackResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/rollback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ versionId }),
  });
  return handleResponse<VersionRollbackResponse>(res, 'Rollback failed');
}

export async function forkFromVersion(
  projectId: string,
  versionId: string,
  label?: string,
  prompt?: string
): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/fork`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ fromVersionId: versionId, newLabel: label, prompt }),
  });
  const json = await handleResponse<{ success: boolean; project: HardwareProject }>(res, 'Fork failed');
  return json.project;
}
