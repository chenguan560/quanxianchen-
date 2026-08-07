import { useState, useEffect } from 'react';
import type { DevOpsDeploy, AmazonThreadResult } from '../types';
import { searchDevOpsParts } from '../api';
import { proxyImage } from '../utils/imageProxy';
import { safeExternalUrl } from '../utils/safeUrl';

interface Props {
  deploy?: DevOpsDeploy;
  projectTitle?: string;
}

export default function DevOpsDeployPanel({ deploy, projectTitle }: Props) {
  const [amazonResults, setAmazonResults] = useState<AmazonThreadResult[] | null>(null);
  const [amazonSource, setAmazonSource] = useState<'live' | 'fallback' | null>(null);
  const [amazonLoading, setAmazonLoading] = useState(false);
  const [amazonError, setAmazonError] = useState('');

  useEffect(() => {
    if (!deploy && projectTitle) {
      setAmazonLoading(true);
      setAmazonError('');
      setAmazonResults(null);
      setAmazonSource(null);
      searchDevOpsParts(projectTitle)
        .then(data => {
          if (data.success && data.results.length > 0) {
            setAmazonResults(data.results);
            setAmazonSource(data.source);
          } else {
            setAmazonError(data.error || '未找到相关产品');
          }
        })
        .catch(err => setAmazonError(err.message))
        .finally(() => setAmazonLoading(false));
    }
  }, [deploy, projectTitle]);

  // 有 deploy 数据时显示原有内容
  if (deploy) {
    return (
      <div className="panel">
        <div className="panel-header">DevOps 部署</div>
        <div className="panel-body">
          {/* 容器镜像 */}
          {(deploy.containerImage || deploy.containerTag) && (
            <div className="panel-section">
              <h4>容器镜像</h4>
              <p>
                {deploy.containerImage || '—'}
                {deploy.containerTag ? `:${deploy.containerTag}` : ''}
              </p>
            </div>
          )}

          {/* Dockerfile 和 CI 配置 */}
          <div className="panel-section">
            <h4>构建配置</h4>
            <ul className="build-config-list">
              {deploy.dockerfileUrl && safeExternalUrl(deploy.dockerfileUrl) && (
                <li>
                  <a href={safeExternalUrl(deploy.dockerfileUrl)} target="_blank" rel="noopener noreferrer">
                    Dockerfile
                  </a>
                </li>
              )}
              {deploy.ciConfigUrl && safeExternalUrl(deploy.ciConfigUrl) && (
                <li>
                  <a href={safeExternalUrl(deploy.ciConfigUrl)} target="_blank" rel="noopener noreferrer">
                    CI 配置文件
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* CI 平台 */}
          {deploy.ciPlatform && (
            <div className="panel-section">
              <h4>CI 平台</h4>
              <span className={`ci-badge ci-${deploy.ciPlatform}`}>
                {deploy.ciPlatform === 'github-actions'
                  ? 'GitHub Actions'
                  : deploy.ciPlatform === 'gitlab-ci'
                  ? 'GitLab CI'
                  : deploy.ciPlatform === 'jenkins'
                  ? 'Jenkins'
                  : '其他'}
              </span>
            </div>
          )}

          {/* 环境变量 */}
          {deploy.environmentVariables.length > 0 && (
            <div className="panel-section">
              <h4>环境变量</h4>
              <table className="deploy-table">
                <thead>
                  <tr>
                    <th>键</th>
                    <th>值</th>
                  </tr>
                </thead>
                <tbody>
                  {deploy.environmentVariables.map((env, i) => (
                    <tr key={i}>
                      <td>{env.key}</td>
                      <td>{env.secret ? '••••••••' : env.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 部署目标 */}
          {deploy.deployTargets.length > 0 && (
            <div className="panel-section">
              <h4>部署目标</h4>
              <table className="deploy-table">
                <thead>
                  <tr>
                    <th>名称</th>
                    <th>类型</th>
                    <th>地址</th>
                    <th>区域</th>
                  </tr>
                </thead>
                <tbody>
                  {deploy.deployTargets.map((t, i) => (
                    <tr key={i}>
                      <td>{t.name}</td>
                      <td>{t.type}</td>
                      <td>
                        {t.url && safeExternalUrl(t.url) ? (
                          <a href={safeExternalUrl(t.url)} target="_blank" rel="noopener noreferrer">
                            {t.url}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{t.region || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 健康检查端点 */}
          {deploy.healthCheckEndpoint && safeExternalUrl(deploy.healthCheckEndpoint) && (
            <div className="panel-section">
              <h4>健康检查端点</h4>
              <p>
                <a href={safeExternalUrl(deploy.healthCheckEndpoint)} target="_blank" rel="noopener noreferrer">
                  {deploy.healthCheckEndpoint}
                </a>
              </p>
            </div>
          )}

          {/* 备注 */}
          {deploy.notes && (
            <div className="panel-section">
              <h4>备注</h4>
              <p>{deploy.notes}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // loading 状态
  if (amazonLoading) {
    return (
      <div className="panel">
        <div className="panel-header">DevOps 部署</div>
        <div className="amazon-loading" style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          正在搜索相关产品...
        </div>
      </div>
    );
  }

  // error 状态
  if (amazonError) {
    return (
      <div className="panel">
        <div className="panel-header">DevOps 部署</div>
        <div className="amazon-error" style={{ padding: '24px', textAlign: 'center', color: 'var(--color-danger)' }}>
          {amazonError}
        </div>
      </div>
    );
  }

  // Amazon 产品结果
  if (amazonResults && amazonResults.length > 0) {
    return (
      <div className="panel amazon-source-section">
        <div className="panel-header">
          DevOps 部署
          <span
            className="amazon-source-label"
            style={{
              fontSize: '0.75em',
              fontWeight: 400,
              marginLeft: 8,
              padding: '2px 8px',
              borderRadius: 4,
              background: amazonSource === 'live' ? 'var(--color-primary)' : 'var(--color-warning)',
              color: '#fff',
            }}
          >
            {amazonSource === 'live' ? 'Live' : 'Fallback'}
          </span>
        </div>
        <div className="panel-body">
          <h4 style={{ marginBottom: 12 }}>Related Hardware</h4>
          <div
            className="amazon-product-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 16,
            }}
          >
            {amazonResults.map((product, idx) => (
              <div
                key={idx}
                className="amazon-product-card"
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  overflow: 'hidden',
                  background: 'var(--color-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {product.imageUrl && (
                  <div className="amazon-product-image" style={{ height: 140, overflow: 'hidden' }}>
                    <img
                      src={proxyImage(product.imageUrl)}
                      alt={product.title}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="amazon-product-info" style={{ padding: 12, flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div
                    className="amazon-product-title"
                    style={{
                      fontWeight: 600,
                      fontSize: '0.85em',
                      lineHeight: 1.3,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {product.title}
                  </div>
                  <div className="amazon-product-price" style={{ fontWeight: 700, fontSize: '1.1em', color: 'var(--color-primary)' }}>
                    {product.currency} {product.price.toFixed(2)}
                  </div>
                  {product.rating != null && (
                    <div className="amazon-product-rating" style={{ fontSize: '0.8em', color: 'var(--color-text-secondary)' }}>
                      {'★'.repeat(Math.round(product.rating))} {product.rating.toFixed(1)}
                      {product.reviewCount != null && <span> ({product.reviewCount})</span>}
                    </div>
                  )}
                  <div
                    className="amazon-product-stock"
                    style={{
                      fontSize: '0.8em',
                      color: product.inStock ? 'var(--color-success)' : 'var(--color-danger)',
                    }}
                  >
                    {product.inStock ? '有库存' : '缺货'}
                  </div>
                  <a
                    href={product.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="amazon-view-link"
                    style={{
                      marginTop: 'auto',
                      display: 'inline-block',
                      padding: '6px 12px',
                      background: 'var(--color-primary)',
                      color: '#fff',
                      borderRadius: 4,
                      textDecoration: 'none',
                      fontSize: '0.85em',
                      textAlign: 'center',
                    }}
                  >
                    查看详情
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 兜底：无 deploy 也无结果
  return (
    <div className="panel">
      <div className="panel-header">DevOps 部署</div>
      <div className="empty-state">暂无 DevOps 部署数据</div>
    </div>
  );
}
