import { useState, useEffect } from 'react';
import type { ManufacturingDeploy, AmazonThreadResult } from '../types';
import { searchManufacturingParts } from '../api';
import { proxyImage } from '../utils/imageProxy';
import { safeExternalUrl } from '../utils/safeUrl';

interface Props {
  deploy?: ManufacturingDeploy;
  projectTitle?: string;
}

export default function ManufacturingDeployPanel({ deploy, projectTitle }: Props) {
  const [amazonResults, setAmazonResults] = useState<AmazonThreadResult[] | null>(null);
  const [amazonSource, setAmazonSource] = useState<'live' | 'fallback' | null>(null);
  const [amazonLoading, setAmazonLoading] = useState(false);
  const [amazonError, setAmazonError] = useState('');

  useEffect(() => {
    if ((!deploy || !deploy.gerberFiles || deploy.gerberFiles.length === 0) && projectTitle) {
      setAmazonLoading(true);
      setAmazonError('');
      setAmazonResults(null);
      setAmazonSource(null);
      searchManufacturingParts(projectTitle)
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
  if (deploy && deploy.gerberFiles && deploy.gerberFiles.length > 0) {
    return (
      <div className="panel">
        <div className="panel-header">制造部署</div>
        <div className="panel-body">
          {/* Gerber 文件列表 */}
          <div className="panel-section">
            <h4>Gerber 文件</h4>
            <ul className="gerber-file-list">
              {deploy.gerberFiles.map((f, i) => (
                <li key={i}>
                  <a href={`data:application/octet-stream;base64,${f.content}`} download={f.filename}>
                    {f.filename}
                  </a>
                  <span className="gerber-layer"> ({f.layer})</span>
                </li>
              ))}
            </ul>
          </div>

          {/* BOM 导出链接 */}
          {deploy.bomExportUrl && safeExternalUrl(deploy.bomExportUrl) && (
            <div className="panel-section">
              <h4>BOM 导出</h4>
              <a href={safeExternalUrl(deploy.bomExportUrl)} target="_blank" rel="noopener noreferrer">
                下载 BOM 文件
              </a>
            </div>
          )}

          {/* CPL 表格 */}
          {deploy.cplItems.length > 0 && (
            <div className="panel-section">
              <h4>元件贴装数据 (CPL)</h4>
              <table className="deploy-table">
                <thead>
                  <tr>
                    <th>位号</th>
                    <th>值</th>
                    <th>封装</th>
                    <th>X</th>
                    <th>Y</th>
                    <th>旋转</th>
                    <th>面</th>
                  </tr>
                </thead>
                <tbody>
                  {deploy.cplItems.map((item, i) => (
                    <tr key={i}>
                      <td>{item.reference}</td>
                      <td>{item.value}</td>
                      <td>{item.package}</td>
                      <td>{item.x}</td>
                      <td>{item.y}</td>
                      <td>{item.rotation}°</td>
                      <td>{item.side === 'top' ? '顶层' : '底层'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 拼板信息 */}
          {deploy.panelization && (
            <div className="panel-section">
              <h4>拼板信息</h4>
              <p>{deploy.panelization}</p>
            </div>
          )}

          {/* 工厂列表 */}
          {deploy.factories.length > 0 && (
            <div className="panel-section">
              <h4>合作工厂</h4>
              <ul className="factory-list">
                {deploy.factories.map((f, i) => (
                  <li key={i} className={f.preferred ? 'preferred-factory' : ''}>
                    <strong>{f.name}</strong>
                    {f.preferred && <span className="preferred-badge">首选</span>}
                    {f.address && <div className="factory-address">地址: {f.address}</div>}
                    {f.contact && <div className="factory-contact">联系人: {f.contact}</div>}
                  </li>
                ))}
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
        <div className="panel-header">制造部署</div>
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
        <div className="panel-header">制造部署</div>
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
          制造部署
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
          <h4 style={{ marginBottom: 12 }}>推荐生产物料</h4>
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
      <div className="panel-header">制造部署</div>
      <div className="empty-state">暂无制造部署数据</div>
    </div>
  );
}
