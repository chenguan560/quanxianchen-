import { Component, type ReactNode } from 'react';

interface Props { children: ReactNode; fallback?: ReactNode; fallbackTitle?: string }
interface State { hasError: boolean }

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      const title = this.props.fallbackTitle ?? '组件加载失败，请刷新页面重试。';
      return this.props.fallback ?? (
        <div style={{
          padding: '32px 20px',
          color: '#b91c1c',
          background: '#fef2f2',
          borderRadius: 8,
          textAlign: 'center',
          fontSize: 14,
        }}>
          {title}
        </div>
      );
    }
    return this.props.children;
  }
}
