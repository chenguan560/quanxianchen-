import type {
  GenerateResponse,
  ProjectsListResponse,
  ProjectResponse,
  HardwareProject,
  VersionListResponse,
  VersionDiffResponse,
  VersionRollbackResponse,
  AppSettings,
  SettingsResponse,
  ChatResponse,
  ModificationResult,
  CircuitSimProject,
  SimAnalysis,
} from './types';

export const API_BASE = '/api';

export async function generateProject(prompt: string): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });

  const data: GenerateResponse = await res.json();

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Generation failed');
  }

  return data.project;
}

export async function listProjects(): Promise<ProjectsListResponse['projects']> {
  const res = await fetch(`${API_BASE}/projects`);
  const data: ProjectsListResponse = await res.json();

  if (!data.success) {
    throw new Error('Failed to fetch projects');
  }

  return data.projects;
}

export async function getProject(id: string): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${id}`);
  const data: ProjectResponse = await res.json();

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Project not found');
  }

  return data.project;
}

export async function updateProjectTitle(id: string, title: string): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${id}/title`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });

  const data: ProjectResponse = await res.json();

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to update project title');
  }

  return data.project;
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${id}`, {
    method: 'DELETE',
  });

  const data = await res.json();

  if (!data.success) {
    throw new Error(data.error || 'Failed to delete project');
  }
}

// ===== 版本管理 API =====

export async function getVersions(projectId: string): Promise<VersionListResponse['versions']> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/versions`);
  const data: VersionListResponse = await res.json();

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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, label, affectedModules }),
  });

  const data = await res.json();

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
  });

  const data = await res.json();

  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to switch version');
  }

  return data.project;
}

export async function exportProject(id: string, format: 'json' | 'html' | 'markdown' | 'pdf'): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${id}/export?format=${format}`);

  // 如果服务端返回 JSON 错误，读取并抛详细错误而不是下载错误 JSON
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errData = await res.json();
      throw new Error(errData.error || `Export failed: ${res.statusText}`);
    }
    throw new Error(`Export failed: ${res.statusText}`);
  }

  // 对于 export，响应本身就是文件内容（不是标准 API 包装）
  // 直接作为 blob 处理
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
  const data: SettingsResponse = await res.json();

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

  const data: SettingsResponse = await res.json();

  if (!data.success || !data.settings) {
    throw new Error(data.error || 'Failed to update settings');
  }

  return data.settings;
}

export async function diffVersions(
  projectId: string,
  versionId: string
): Promise<VersionDiffResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/versions/${versionId}/diff`);
  const data: VersionDiffResponse = await res.json();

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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label }),
  });
  const data = await res.json();
  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to create snapshot');
  }
  return data.project;
}

/** 回退到指定版本（创建一个基于旧版本的新版本） */
export async function rollbackToVersion(
  projectId: string,
  versionId: string
): Promise<VersionRollbackResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/rollback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ versionId }),
  });
  const data: VersionRollbackResponse = await res.json();
  if (!data.success) {
    throw new Error(data.error || 'Failed to rollback');
  }
  return data;
}

/** 从指定版本分叉（创建一个新分支版本） */
export async function forkFromVersion(
  projectId: string,
  fromVersionId: string,
  newLabel?: string,
  prompt?: string
): Promise<HardwareProject> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/fork`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromVersionId, newLabel, prompt }),
  });
  const data = await res.json();
  if (!data.success || !data.project) {
    throw new Error(data.error || 'Failed to fork version');
  }
  return data.project;
}

// =====================
//  Phase 1 — 聊天与修改
// =====================

/** 发送聊天消息，获取 AI 回复 */
export async function sendChatMessage(
  projectId: string,
  message: string,
  messages?: { role: string; text: string }[]
): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, messages }),
  });
  const data: ChatResponse = await res.json();
  if (!data.success) {
    throw new Error('Chat request failed');
  }
  return data;
}

/** 发送修改指令，执行并返回更新后的项目 */
export async function modifyProject(
  projectId: string,
  message: string,
  mode?: string
): Promise<ModificationResult> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, mode }),
  });
  const data: ModificationResult = await res.json();
  if (!data.success) {
    throw new Error(data.message || 'Modification failed');
  }
  return data;
}

// ==========================
//  Phase 1.5 — 工业增强操作
// ==========================

/** 富化接线图数据 */
export async function enrichWiring(projectId: string): Promise<ModificationResult> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/enrich-wiring`, { method: 'POST' });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Wiring enrichment failed');
  return data;
}

/** 生成正式文档（返回文档内容的 blob URL） */
export async function generateDocument(projectId: string): Promise<string> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/generate-doc`, { method: 'POST' });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errData = await res.json();
      throw new Error(errData.error || 'Document generation failed');
    }
    throw new Error('Document generation failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  return url;
}

/** 发布项目 */
export async function publishProject(projectId: string): Promise<{ publishedAt: string; link?: string }> {
  const res = await fetch(`${API_BASE}/projects/${projectId}/publish`, { method: 'POST' });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Publish failed');
  return data;
}

// ==========================
//  Phase 2 — 电路仿真
// ==========================

export async function listCircuitSimProjects(): Promise<CircuitSimProject[]> {
  const res = await fetch(`${API_BASE}/circuitsim`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to list circuit sim projects');
  return data.projects;
}

export async function getCircuitSimProject(id: string): Promise<CircuitSimProject> {
  const res = await fetch(`${API_BASE}/circuitsim/${id}`);
  const data = await res.json();
  if (!data.success || !data.project) throw new Error(data.error || 'Circuit sim project not found');
  return data.project;
}

export async function runCircuitSimAnalysis(
  projectId: string,
  analysisType: string,
  params?: Record<string, unknown>
): Promise<SimAnalysis> {
  const res = await fetch(`${API_BASE}/circuitsim/${projectId}/analyses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analysisType, params }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Analysis failed');
  return data.analysis;
}

// ===== Auth API =====

export async function loginApi(email: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return res.json();
}

export async function registerApi(username: string, email: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  });
  return res.json();
}

export async function getMe(token: string) {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json();
}

// ===== Circuit Sim Chat =====

export async function chatWithCircuitSim(
  projectId: string,
  message: string,
  history?: { role: string; text: string }[]
): Promise<{ reply: string }> {
  const res = await fetch(`${API_BASE}/circuitsim/${projectId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Chat failed');
  return { reply: data.reply };
}

// ===== Amazon 紧固件爬取 API =====

export async function searchAmazonThreads(
  query: string,
  limit: number = 20,
  token?: string
): Promise<import('./types').AmazonSearchResponse> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}/scrape/amazon-threads?${params}`, { headers });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Search failed');
  return data;
}

export async function getAmazonCategories(): Promise<string[]> {
  const res = await fetch(`${API_BASE}/scrape/amazon-threads/categories`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to fetch categories');
  return data.categories;
}
