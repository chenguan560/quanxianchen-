import { useState, useEffect } from 'react';
import type { FirmwareDeploy, AmazonThreadResult } from '../types';
import { searchFirmwareParts } from '../api';
import { proxyImage } from '../utils/imageProxy';
import { safeExternalUrl } from '../utils/safeUrl';

interface Props {
  deploy?: FirmwareDeploy;
  projectTitle?: string;
}

export default function FirmwareDeployPanel({ deploy, projectTitle }: Props) {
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
      searchFirmwareParts(projectTitle)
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
        <div className="panel-header">固件部署</div>
        <div className="panel-body">
          {/* 目标 MCU */}
          <div className="panel-section">
            <h4>目标 MCU</h4>
            <p>{deploy.targetMCU}</p>
          </div>

          {/* 烧录工具 */}
          <div className="panel-section">
            <h4>烧录工具</h4>
            <p>
              {deploy.flashTool}
              {deploy.flashToolUrl && safeExternalUrl(deploy.flashToolUrl) && (
                <>
                  {' — '}
                  <a href={safeExternalUrl(deploy.flashToolUrl)} target="_blank" rel="noopener noreferrer">
                    下载工具
                  </a>
                </>
              )}
            </p>
          </div>

          {/* 协议和波特率 */}
          <div className="panel-section">
            <h4>烧录协议</h4>
            <p>
              {deploy.protocol.toUpperCase()}
              {deploy.baudRate != null && <span> @ {deploy.baudRate} baud</span>}
            </p>
          </div>

          {/* 固件下载链接 */}
          <div className="panel-section">
            <h4>固件下载</h4>
            <ul className="firmware-download-list">
              {deploy.hexUrl && safeExternalUrl(deploy.hexUrl) && (
                <li>
                  <a href={safeExternalUrl(deploy.hexUrl)} target="_blank" rel="noopener noreferrer">
                    下载 HEX 文件
                  </a>
                </li>
              )}
              {deploy.binUrl && safeExternalUrl(deploy.binUrl) && (
                <li>
                  <a href={safeExternalUrl(deploy.binUrl)} target="_blank" rel="noopener noreferrer">
                    下载 BIN 文件
                  </a>
                </li>
              )}
              {deploy.sourceUrl && safeExternalUrl(deploy.sourceUrl) && (
                <li>
                  <a href={safeExternalUrl(deploy.sourceUrl)} target="_blank" rel="noopener noreferrer">
                    下载源代码
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* 编程适配器 */}
          {deploy.programmingAdapter && (
            <div className="panel-section">
              <h4>编程适配器</h4>
              <p>{deploy.programmingAdapter}</p>
            </div>
          )}

          {/* OTA 配置 */}
          {deploy.otaConfig && (
            <div className="panel-section">
              <h4>OTA 配置</h4>
              <ul className="ota-config-list">
                {deploy.otaConfig.serverUrl && safeExternalUrl(deploy.otaConfig.serverUrl) && (
                  <li>
                    <span className="ota-label">服务器:</span>{' '}
                    <a href={safeExternalUrl(deploy.otaConfig.serverUrl)} target="_blank" rel="noopener noreferrer">
                      {deploy.otaConfig.serverUrl}
                    </a>
                  </li>
                )}
                <li>
                  <span className="ota-label">固件版本:</span> {deploy.otaConfig.firmwareVersion}
                </li>
                <li>
                  <span className="ota-label">自动更新:</span>{' '}
                  {deploy.otaConfig.autoUpdate ? '是' : '否'}
                </li>
                <li>
                  <span className="ota-label">更新方式:</span> {deploy.otaConfig.updateMethod.toUpperCase()}
                </li>
              </ul>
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
        <div className="panel-header">固件部署</div>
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
        <div className="panel-header">固件部署</div>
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
          固件部署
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
          <h4 style={{ marginBottom: 12 }}>Dev Boards & Programmers</h4>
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
      <div className="panel-header">固件部署</div>
      <div className="empty-state">暂无固件部署数据</div>
    </div>
  );
}
