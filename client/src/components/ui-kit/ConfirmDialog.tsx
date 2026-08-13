import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { InfoIcon, WarningIcon } from '../icons/Icons';
import './ConfirmDialog.css';

export type ConfirmVariant = 'danger' | 'primary' | 'warning';

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  /** 确认按钮文字（多语言场景由调用方传翻译结果），默认 "确定" */
  confirmText?: ReactNode;
  /** 取消按钮文字，默认 "取消" */
  cancelText?: ReactNode;
  variant?: ConfirmVariant;
  /** 提交中状态：禁用交互、按钮显示加载指示 */
  loading?: boolean;
  /** loading 时按钮文字，缺省复用 confirmText */
  loadingText?: ReactNode;
  /** 兼容旧 API：true 等价于 variant="danger" */
  danger?: boolean;
  /** 自定义头部图标，缺省按 variant 显示 WarningIcon/InfoIcon */
  icon?: ReactNode;
  /** 点击遮罩关闭，默认 true（loading 时强制不关闭） */
  closeOnOverlay?: boolean;
  /** Esc 关闭，默认 true */
  closeOnEsc?: boolean;
  className?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 通用确认对话框。自包含样式（不依赖 App.css 的 modal 类），
 * 类名前缀 uk-，CSS 变量同时兼容 App.css 与 industrial 两套主题。
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmText = '确定',
  cancelText = '取消',
  variant = 'primary',
  loading = false,
  loadingText,
  danger = false,
  icon,
  closeOnOverlay = true,
  closeOnEsc = true,
  className,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const effectiveVariant: ConfirmVariant = danger ? 'danger' : variant;
  const canClose = !loading;

  /* ---- Esc 关闭 ---- */
  useEffect(() => {
    if (!open || !closeOnEsc || !canClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, closeOnEsc, canClose, onCancel]);

  if (!open) return null;

  const defaultIcon =
    effectiveVariant === 'primary' ? (
      <InfoIcon size={18} />
    ) : (
      <WarningIcon size={18} />
    );

  return (
    <div
      className="uk-confirm-overlay"
      onMouseDown={closeOnOverlay && canClose ? onCancel : undefined}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className={`uk-confirm${className ? ` ${className}` : ''}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="uk-confirm-header">
          <span
            className={`uk-confirm-icon uk-confirm-icon--${effectiveVariant}`}
            aria-hidden="true"
          >
            {icon ?? defaultIcon}
          </span>
          <h3 className="uk-confirm-title">{title}</h3>
        </div>

        {message != null && <div className="uk-confirm-message">{message}</div>}

        <div className="uk-confirm-actions">
          <button
            type="button"
            className="uk-btn uk-btn--ghost"
            onClick={onCancel}
            disabled={!canClose}
          >
            {cancelText}
          </button>
          <button
            type="button"
            className={`uk-btn uk-btn--${effectiveVariant}`}
            onClick={onConfirm}
            disabled={!canClose}
          >
            {loading && <span className="uk-spinner" aria-hidden="true" />}
            {loading ? (loadingText ?? confirmText) : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
