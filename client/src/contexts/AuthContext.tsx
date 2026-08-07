import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import type { AuthUser } from '../../../shared/types';

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

const TOKEN_KEY = 'hardwareforge-token';
const USER_KEY = 'hardwareforge-user';

/** 安全读取 localStorage（隐私模式/禁用存储时 getItem 可能抛 SecurityError） */
function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 安全写入 localStorage（配额满/禁用时 setItem 抛错，需降级为仅内存态） */
function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 存储不可用（隐私模式等）：保持内存态即可，不抛出
  }
}

/** 安全删除 localStorage */
function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // 初始化：从 localStorage 恢复
  useEffect(() => {
    const savedToken = safeGet(TOKEN_KEY);
    const savedUserRaw = safeGet(USER_KEY);

    if (savedToken && savedUserRaw) {
      try {
        const parsed = JSON.parse(savedUserRaw) as AuthUser;
        // 结构校验：user 必须至少含 id/email，否则视为脏数据一并清理
        if (parsed && typeof parsed === 'object' && typeof parsed.id === 'string' && typeof parsed.email === 'string') {
          setToken(savedToken);
          setUser(parsed);
        } else {
          // 只有 token 或 user 损坏（写入中断/外部清理）：成对清理，不留脏数据
          safeRemove(TOKEN_KEY);
          safeRemove(USER_KEY);
        }
      } catch {
        safeRemove(TOKEN_KEY);
        safeRemove(USER_KEY);
      }
    } else if (savedToken || savedUserRaw) {
      // 只有其中一项（写入中断或一个 key 被外部清理）：成对清理，避免脏数据
      safeRemove(TOKEN_KEY);
      safeRemove(USER_KEY);
    }
    setLoading(false);
  }, []);

  const login = useCallback((newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
    safeSet(TOKEN_KEY, newToken);
    safeSet(USER_KEY, JSON.stringify(newUser));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    safeRemove(TOKEN_KEY);
    safeRemove(USER_KEY);
  }, []);

  // value 用 useMemo 稳定：避免所有 useAuth 消费者因 Provider 重渲染而重渲染
  const value = useMemo<AuthContextType>(
    () => ({
      user,
      token,
      loading,
      login,
      logout,
      isAuthenticated: !!token && !!user,
    }),
    [user, token, loading, login, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export { AuthContext };
