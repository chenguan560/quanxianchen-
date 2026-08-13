import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import './Popconfirm.css';

export type PopconfirmVariant = 'danger' | 'primary';
export type PopconfirmPlacement = 'top' | 'bottom' | 'left' | 'right';

interface PopconfirmProps {
  /** 触发器（建议为 button；点击/回车均可展开气泡） */
  children: ReactNode;
  /** 气泡标题 */
  title: ReactNode;
  /** 可选说明文字 */
  description?: ReactNode;
  /** 确认按钮文字（多语言由调用方传翻译结果），默认 "确认" */
  confirmText?: ReactNode;
  /** 取消按钮文字，默认 "取消" */
  cancelText?: ReactNode;
  /** 确认按钮语义，默认 primary（蓝色）；危险操作用 danger（红色） */
  confirmVariant?: PopconfirmVariant;
  /** 气泡相对 trigger 的方向，默认 bottom；不做边界翻转 */
  placement?: PopconfirmPlacement;
  /** 确认中：按钮禁用 + spinner，且锁定气泡不可关闭（配合受控 open 展示异步确认态） */
  loading?: boolean;
  /** 禁用触发 */
  disabled?: boolean;
  /** 点击外部关闭，默认 true（loading 时忽略） */
  closeOnClickOutside?: boolean;
  /**
   * 受控打开状态。不传时组件内部管理：点确认后自动关闭（同步确认场景）；
   * 异步/loading 场景请传入受控 open，由调用方控制关闭时机。
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  popupClassName?: string;
  onConfirm: () => void;
  /** ESC 或点取消时回调 */
  onCancel?: () => void;
}

/**
 * 行内气泡确认（Popconfirm）：点击 trigger 就地弹出小气泡，非模态。
 * 支持：点击外部关闭、ESC 取消、loading 锁定、四向定位、受控/非受控双模式。
 * 类名前缀 uk-，CSS 变量同时兼容 App.css 与 industrial 两套主题。
 */
export default function Popconfirm({
  children,
  title,
  description,
  confirmText = '确认',
  cancelText = '取消',
  confirmVariant = 'primary',
  placement = 'bottom',
  loading = false,
  disabled = false,
  closeOnClickOutside = true,
  open: controlledOpen,
  onOpenChange,
  className,
  popupClassName,
  onConfirm,
  onCancel,
}: PopconfirmProps) {
  const [innerOpen, setInnerOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const open = controlledOpen ?? innerOpen;
  const isControlled = controlledOpen !== undefined;

  const setOpen = (next: boolean) => {
    if (isControlled) {
      onOpenChange?.(next);
    } else {
      setInnerOpen(next);
    }
  };

  /* ---- 点击外部关闭 + ESC 取消（仅打开时挂载） ---- */
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (!loading && closeOnClickOutside) {
        if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
          setOpen(false);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || loading) return;
      onCancel?.();
      setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading, closeOnClickOutside, onCancel]);

  const handleTriggerClick = () => {
    if (disabled || loading) return;
    setOpen(!open);
  };

  const handleCancel = () => {
    if (loading) return;
    onCancel?.();
    setOpen(false);
  };

  const handleConfirm = () => {
    onConfirm();
    // 非受控：确认后立即关闭（同步场景）；受控时由调用方控制关闭时机
    if (!isControlled) setInnerOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={`uk-popconfirm${disabled ? ' uk-popconfirm--disabled' : ''}${
        className ? ` ${className}` : ''
      }`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={handleTriggerClick}
    >
      {children}

      {open && (
        <div
          role="dialog"
          aria-label={typeof title === 'string' ? title : undefined}
          className={`uk-popconfirm-popup uk-popconfirm-popup--${placement}${
            popupClassName ? ` ${popupClassName}` : ''
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <span className="uk-popconfirm-arrow" aria-hidden="true" />
          <div className="uk-popconfirm-title">{title}</div>
          {description != null && <div className="uk-popconfirm-desc">{description}</div>}
          <div className="uk-popconfirm-actions">
            <button
              type="button"
              className="uk-popconfirm-btn uk-popconfirm-btn--ghost"
              disabled={loading}
              onClick={handleCancel}
            >
              {cancelText}
            </button>
            <button
              type="button"
              className={`uk-popconfirm-btn uk-popconfirm-btn--${confirmVariant}`}
              disabled={loading}
              onClick={handleConfirm}
            >
              {loading && <span className="uk-popconfirm-spinner" aria-hidden="true" />}
              {confirmText}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
