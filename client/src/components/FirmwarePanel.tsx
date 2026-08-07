import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Firmware } from '../types';

interface FirmwarePanelProps {
  firmware: Firmware;
}

export default function FirmwarePanel({ firmware }: FirmwarePanelProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState(0);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!firmware.files[activeTab]) return;
    const content = firmware.files[activeTab].content;
    // 非安全上下文（非 HTTPS/localhost）没有 navigator.clipboard，先探测
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      // 降级：execCommand 方式（旧浏览器/非安全上下文）
      try {
        const ta = document.createElement('textarea');
        ta.value = content;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('execCommand copy failed');
      } catch {
        setCopyError(true);
        setTimeout(() => setCopyError(false), 3000);
        return;
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
      setTimeout(() => setCopyError(false), 3000);
    }
  }, [firmware.files, activeTab]);

  const handleDownload = useCallback(() => {
    const file = firmware.files[activeTab];
    if (!file) return;
    const blob = new Blob([file.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [firmware.files, activeTab]);

  if (!firmware.files?.length) {
    return (
      <div className="panel">
        <div className="panel-header">{t('panel.firmware')}</div>
        <div className="panel-body">
          <p style={{ color: 'var(--color-text-secondary)' }}>{t('firmware.noData', 'No firmware data available.')}</p>
        </div>
      </div>
    );
  }

  const activeFile = firmware.files[activeTab];

  return (
    <div className="panel">
      <div className="panel-header">
        <span>{t('panel.firmware')}</span>
        <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
          {firmware.platform} · {firmware.language}
        </span>
      </div>

      {/* Meta info */}
      {(firmware.libraries?.length || firmware.setupGuide) && (
        <div className="firmware-meta">
          {firmware.libraries && firmware.libraries.length > 0 && (
            <div className="firmware-meta-item">
              <span className="firmware-meta-label">{t('firmware.libraries', 'Libraries')}: </span>
              <span>{firmware.libraries.join(', ')}</span>
            </div>
          )}
          {firmware.setupGuide && (
            <div className="firmware-meta-item">
              <span className="firmware-meta-label">{t('firmware.setupGuide', 'Setup Guide')}: </span>
              <span>{firmware.setupGuide}</span>
            </div>
          )}
        </div>
      )}

      {/* File tabs */}
      {firmware.files.length > 1 && (
        <div className="firmware-tabs">
          {firmware.files.map((file, idx) => (
            <button
              key={idx}
              className={`firmware-tab ${idx === activeTab ? 'active' : ''}`}
              onClick={() => setActiveTab(idx)}
            >
              {file.filename}
            </button>
          ))}
        </div>
      )}

      {/* Code display */}
      <div className="firmware-code-wrapper">
        <div className="firmware-code-header">
          <span className="firmware-filename">{activeFile.filename}</span>
          <div className="firmware-code-actions">
            {activeFile.description && (
              <span className="firmware-file-desc">{activeFile.description}</span>
            )}
            <button className="btn btn-secondary firmware-action-btn" onClick={handleCopy}>
              {copied ? t('firmware.copied', 'Copied') : t('firmware.copy', 'Copy')}
            </button>
            {copyError && (
              <span className="firmware-copy-error" role="alert">
                {t('firmware.copyError', '复制失败，请手动选择文本复制')}
              </span>
            )}
            <button className="btn btn-secondary firmware-action-btn" onClick={handleDownload}>
              {t('firmware.download', 'Download')}
            </button>
          </div>
        </div>
        <pre className="firmware-code">
          <code>{activeFile.content}</code>
        </pre>
      </div>
    </div>
  );
}
