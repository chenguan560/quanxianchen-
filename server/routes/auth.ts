import { Router } from 'express';
import crypto from 'node:crypto';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import {
  signToken,
  hashPassword,
  comparePassword,
  findUserByEmail,
  findUserByGithubId,
  findUserById,
  createUser,
  toAuthUser,
} from '../utils/auth.js';
import {
  getGitHubAuthUrl,
  getGitHubAccessToken,
  getGitHubUser,
  isGitHubAuthConfigured,
  getFrontendRedirectUrl,
} from '../utils/github.js';

const router = Router();

// ===== 注册 =====
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      res.status(400).json({ success: false, error: '用户名、邮箱和密码不能为空' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ success: false, error: '密码长度至少 6 位' });
      return;
    }

    const existing = findUserByEmail(email);
    if (existing) {
      res.status(409).json({ success: false, error: '该邮箱已被注册' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const stored = createUser({ username, email, passwordHash });
    const token = signToken(stored.id, stored.email);

    res.status(201).json({ success: true, token, user: toAuthUser(stored) });
  } catch (err) {
    console.error('[Auth] Register error:', err);
    res.status(500).json({ success: false, error: '注册失败，请稍后重试' });
  }
});

// ===== 登录 =====
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ success: false, error: '邮箱和密码不能为空' });
      return;
    }

    const stored = findUserByEmail(email);
    if (!stored || !stored.passwordHash) {
      res.status(401).json({ success: false, error: '邮箱或密码错误' });
      return;
    }

    const valid = await comparePassword(password, stored.passwordHash);
    if (!valid) {
      res.status(401).json({ success: false, error: '邮箱或密码错误' });
      return;
    }

    const token = signToken(stored.id, stored.email);
    res.json({ success: true, token, user: toAuthUser(stored) });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    res.status(500).json({ success: false, error: '登录失败，请稍后重试' });
  }
});

// ===== 获取当前用户 =====
router.get('/me', requireAuth, (req: AuthRequest, res) => {
  const stored = findUserById(req.userId!);
  if (!stored) {
    res.status(404).json({ success: false, error: '用户不存在' });
    return;
  }
  res.json({ success: true, user: toAuthUser(stored) });
});

// ===== 登出（客户端清除 token 即可，这里只做确认）=====
router.post('/logout', (_req, res) => {
  res.json({ success: true, message: '已登出' });
});

// ===== GitHub OAuth 登录入口 =====
const OAUTH_STATE_COOKIE = 'github_oauth_state';

/** 手动解析 Cookie 头（服务端未引入 cookie-parser 依赖） */
function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}

router.get('/github', (_req, res) => {
  if (!isGitHubAuthConfigured()) {
    res.status(501).json({ success: false, error: 'GitHub OAuth 未配置，请在环境变量中设置 GITHUB_CLIENT_ID 和 GITHUB_CLIENT_SECRET' });
    return;
  }
  // 防登录 CSRF：生成随机 state 存入 HttpOnly cookie，回调时校验一致
  const state = crypto.randomUUID();
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000, // 10 分钟
    path: '/',
  });
  res.redirect(getGitHubAuthUrl(state));
});

// ===== GitHub OAuth 回调 =====
router.get('/github/callback', async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code || typeof code !== 'string') {
      res.redirect(`${getFrontendRedirectUrl()}/login?error=invalid_code`);
      return;
    }

    // 校验 state，防登录 CSRF：不匹配则拒绝换取 token
    const expectedState = parseCookies(req.headers.cookie)[OAUTH_STATE_COOKIE];
    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });
    if (!state || typeof state !== 'string' || !expectedState || state !== expectedState) {
      console.warn('[Auth] GitHub OAuth state mismatch, possible login CSRF');
      res.redirect(`${getFrontendRedirectUrl()}/login?error=state_mismatch`);
      return;
    }

    const accessToken = await getGitHubAccessToken(code);
    const githubUser = await getGitHubUser(accessToken);

    // 查找是否已有该 GitHub 用户
    let stored = findUserByGithubId(githubUser.id);

    if (!stored) {
      // 检查邮箱是否已被其他账号使用
      const existingByEmail = findUserByEmail(githubUser.email);
      if (existingByEmail) {
        // 如果邮箱已注册，关联 GitHub ID
        // 简单起见：创建新用户（使用 login 作为用户名后缀避免冲突）
        stored = createUser({
          username: `${githubUser.login}_github`,
          email: githubUser.email,
          githubId: githubUser.id,
          avatar: githubUser.avatar_url,
        });
      } else {
        stored = createUser({
          username: githubUser.login,
          email: githubUser.email,
          githubId: githubUser.id,
          avatar: githubUser.avatar_url,
        });
      }
    }

    const token = signToken(stored.id, stored.email);
    // token 放 URL fragment（# 之后）不进入服务端日志/Referer；同时禁止 Referer 外泄
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(`${getFrontendRedirectUrl()}/auth/callback#token=${token}`);
  } catch (err) {
    console.error('[Auth] GitHub callback error:', err);
    res.redirect(`${getFrontendRedirectUrl()}/login?error=github_auth_failed`);
  }
});

export default router;
