import { lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Header from './components/Header';
// 首屏路径（首页/登录/注册/回调）保持直载，避免多一次请求拖慢首屏
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import AuthCallback from './pages/AuthCallback';
// 重型页面按需懒加载，各自打包为独立 chunk（three.js 等依赖随页面进入独立分块）
const Projects = lazy(() => import(/* webpackChunkName: "projects" */ './pages/Projects'));
const ProjectView = lazy(() => import(/* webpackChunkName: "project-view" */ './pages/ProjectView'));
const Settings = lazy(() => import(/* webpackChunkName: "settings" */ './pages/Settings'));
const IndustrialPage = lazy(() => import(/* webpackChunkName: "industrial" */ './pages/IndustrialPage'));
const CircuitSimPage = lazy(() => import(/* webpackChunkName: "circuitsim" */ './pages/CircuitSimPage'));
const Community = lazy(() => import(/* webpackChunkName: "community" */ './components/Community'));

/** 页面级加载占位，复用现有 .spinner 样式 */
function PageFallback() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
      }}
    >
      <div className="spinner" />
    </div>
  );
}

export default function App() {
  const location = useLocation();
  const isImmersivePage = location.pathname === '/'
    || location.pathname.startsWith('/industrial/')
    || location.pathname.startsWith('/circuitsim/')
    || location.pathname === '/login'
    || location.pathname === '/register'
    || location.pathname.startsWith('/auth/');

  return (
    <AuthProvider>
      <div className="app">
        {!isImmersivePage && <Header />}
        <main className={`main-content${isImmersivePage ? ' main-content--immersive' : ''}`}>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/project/:id" element={<ProjectView />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/industrial/:projectId" element={<IndustrialPage />} />
              <Route path="/circuitsim/:projectId" element={<CircuitSimPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/community" element={<Community />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </AuthProvider>
  );
}
