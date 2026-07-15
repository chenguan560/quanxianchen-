/**
 * GitHub OAuth 工具
 */
export interface GitHubUser {
  id: string;
  login: string;
  email: string;
  avatar_url: string;
}

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const GITHUB_CALLBACK_URL = process.env.GITHUB_CALLBACK_URL || 'http://localhost:3001/api/auth/github/callback';

/** 生成 GitHub OAuth 授权链接 */
export function getGitHubAuthUrl(): string {
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: GITHUB_CALLBACK_URL,
    scope: 'read:user user:email',
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

/** 用 code 换取 access token */
export async function getGitHubAccessToken(code: string): Promise<string> {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      client_id: GITHUB_CLIENT_ID,
      client_secret: GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: GITHUB_CALLBACK_URL,
    }),
  });

  const data = await res.json();
  if (!data.access_token) {
    throw new Error(data.error_description || 'Failed to get GitHub access token');
  }
  return data.access_token;
}

/** 用 access token 获取用户信息 */
export async function getGitHubUser(accessToken: string): Promise<GitHubUser> {
  // 获取用户基本信息
  const userRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!userRes.ok) {
    throw new Error(`GitHub API error: ${userRes.status}`);
  }

  const userData = await userRes.json();

  // 获取主邮箱
  let email = userData.email || '';
  if (!email) {
    try {
      const emailRes = await fetch('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const emails = await emailRes.json();
      const primary = emails.find((e: any) => e.primary && e.verified);
      if (primary) email = primary.email;
    } catch {
      // 忽略邮箱获取失败
    }
  }

  return {
    id: String(userData.id),
    login: userData.login,
    email: email || `${userData.login}@github.user`,
    avatar_url: userData.avatar_url || '',
  };
}

/** 检查 GitHub OAuth 是否已配置 */
export function isGitHubAuthConfigured(): boolean {
  return !!(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET);
}

/** 获取前端重定向 URL（登录成功后跳转） */
export function getFrontendRedirectUrl(): string {
  return process.env.FRONTEND_URL || 'http://localhost:5173';
}
