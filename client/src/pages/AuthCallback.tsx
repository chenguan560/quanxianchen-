import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE } from '../api';

/**
 * GitHub OAuth 回调处理页面
 * URL 格式: /auth/callback?token=xxx
 */
export default function AuthCallback() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [status, setStatus] = useState('处理中…');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    if (!token) {
      setStatus('授权失败：缺少 token');
      setTimeout(() => navigate('/login'), 2000);
      return;
    }

    // 用 token 获取用户信息
    fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(res =>
        res.json().catch(() => {
          // JSON 解析失败 → 返回空对象，走 catch 分支
          return {};
        })
      )
      .then(data => {
        if (data.success && data.user) {
          login(token, data.user);
          navigate('/projects');
        } else {
          setStatus('登录验证失败');
          setTimeout(() => navigate('/login'), 2000);
        }
      })
      .catch(() => {
        setStatus('网络错误');
        setTimeout(() => navigate('/login'), 2000);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <h1 className="auth-title">GitHub 登录</h1>
        <p>{status}</p>
      </div>
    </div>
  );
}
