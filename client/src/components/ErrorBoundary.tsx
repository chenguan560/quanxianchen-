import { Component, type ReactNode, type ErrorInfo } from 'react';
import { withTranslation, type WithTranslation } from 'react-i18next';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props & WithTranslation, State> {
  constructor(props: Props & WithTranslation) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    const { t } = this.props;
    if (this.state.hasError) {
      return (
        <div className="panel">
          <div className="panel-header">{this.props.fallbackTitle || t('errorBoundary.panelError')}</div>
          <div className="panel-body">
            <p style={{ color: 'var(--color-danger)', fontSize: '0.85rem' }}>
              {t('errorBoundary.errorMessage')}
            </p>
            <button
              className="btn btn-secondary"
              style={{ marginTop: 12, padding: '6px 12px', fontSize: '0.8rem' }}
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              {t('errorBoundary.retry')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default withTranslation()(ErrorBoundary);
