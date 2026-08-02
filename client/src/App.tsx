import { Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Home from './pages/Home';
import Projects from './pages/Projects';
import ProjectView from './pages/ProjectView';
import Settings from './pages/Settings';
import IndustrialPage from './pages/IndustrialPage';
import CircuitSimPage from './pages/CircuitSimPage';
import Community from './components/Community';
import Login from './pages/Login';
import Register from './pages/Register';
import AuthCallback from './pages/AuthCallback';
import Header from './components/Header';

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
        </main>
      </div>
    </AuthProvider>
  );
}
