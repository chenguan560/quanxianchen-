import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { CheckIcon, ChevronDown } from '../icons/Icons';
import './Dropdown.css';

export type DropdownPlacement = 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';

export interface DropdownOption {
  value: string | number;
  label: ReactNode;
  /** 选项前的图标（可选） */
  icon?: ReactNode;
  disabled?: boolean;
  /** 危险操作选项（红色文字） */
  danger?: boolean;
  /** 渲染为分隔线 */
  divider?: boolean;
}

interface DropdownProps {
  /** 触发器内容（应为纯内容，组件会将其渲染进内部 button 中） */
  trigger: ReactNode;
  options: DropdownOption[];
  /** 当前选中值（受控，仅用于高亮） */
  value?: string | number | null;
  onChange?: (value: string | number) => void;
  /** 菜单展开方向，默认 bottom-start */
  placement?: DropdownPlacement;
  disabled?: boolean;
  /** 是否显示触发箭头，默认 true */
  chevron?: boolean;
  /** 菜单最大高度（px），超出滚动，默认 320 */
  maxHeight?: number;
  closeOnSelect?: boolean;
  /** 触发按钮的无障碍标签 */
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
}

/**
 * 通用下拉菜单（自绘，不依赖原生 <select>）。
 * 支持：外部点击/Escape 关闭、方向键 + Enter 键盘导航、选中项高亮、分隔线、四向定位。
 * 类名前缀 uk-，CSS 变量同时兼容 App.css 与 industrial 两套主题。
 */
export default function Dropdown({
  trigger,
  options,
  value = null,
  onChange,
  placement = 'bottom-start',
  disabled = false,
  chevron = true,
  maxHeight = 320,
  closeOnSelect = true,
  ariaLabel,
  className,
  menuClassName,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLLIElement | null>>([]);

  // 可交互（可选中）的选项索引
  const selectable = options
    .map((opt, i) => (opt.divider || opt.disabled ? -1 : i))
    .filter((i) => i >= 0);
  const firstSelectable = selectable.length > 0 ? selectable[0] : -1;

  /* ---- 外部点击关闭 ---- */
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  /* ---- 高亮项滚动到可视区 ---- */
  useEffect(() => {
    if (open && highlighted >= 0) {
      itemRefs.current[highlighted]?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, highlighted]);

  const openMenu = () => {
    setOpen(true);
    setHighlighted(firstSelectable);
  };

  const closeMenu = () => {
    setOpen(false);
    setHighlighted(-1);
  };

  const toggleMenu = () => {
    if (disabled) return;
    if (open) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  const moveHighlight = (dir: 1 | -1) => {
    if (selectable.length === 0) return;
    const pos = selectable.indexOf(highlighted);
    const next = (pos + dir + selectable.length) % selectable.length;
    setHighlighted(selectable[next]);
  };

  const select = (opt: DropdownOption) => {
    if (opt.divider || opt.disabled) return;
    onChange?.(opt.value);
    if (closeOnSelect) closeMenu();
  };

  /* ---- 键盘导航（打开时整体接管） ---- */
  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
        break;
      case 'ArrowDown':
        e.preventDefault();
        moveHighlight(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveHighlight(-1);
        break;
      case 'Home':
        e.preventDefault();
        if (firstSelectable >= 0) setHighlighted(firstSelectable);
        break;
      case 'End':
        e.preventDefault();
        if (selectable.length > 0) setHighlighted(selectable[selectable.length - 1]);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (highlighted >= 0) select(options[highlighted]);
        break;
      case 'Tab':
        closeMenu();
        break;
    }
  };

  return (
    <div
      ref={rootRef}
      className={`uk-dropdown${className ? ` ${className}` : ''}`}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className="uk-dropdown-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleMenu}
      >
        <span className="uk-dropdown-trigger-label">{trigger}</span>
        {chevron && (
          <ChevronDown
            size={14}
            className={`uk-dropdown-chevron${open ? ' uk-dropdown-chevron--open' : ''}`}
          />
        )}
      </button>

      {open && (
        <ul
          role="listbox"
          className={`uk-dropdown-menu uk-dropdown-menu--${placement}${menuClassName ? ` ${menuClassName}` : ''}`}
          style={maxHeight ? { maxHeight } : undefined}
        >
          {options.map((opt, i) =>
            opt.divider ? (
              <li key={`divider-${i}`} role="separator" className="uk-dropdown-divider" />
            ) : (
              <li
                key={String(opt.value)}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                role="option"
                aria-selected={opt.value === value}
                aria-disabled={opt.disabled || undefined}
                className={[
                  'uk-dropdown-option',
                  highlighted === i ? 'uk-dropdown-option--highlighted' : '',
                  opt.value === value ? 'uk-dropdown-option--selected' : '',
                  opt.disabled ? 'uk-dropdown-option--disabled' : '',
                  opt.danger ? 'uk-dropdown-option--danger' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => !opt.disabled && setHighlighted(i)}
                onClick={() => select(opt)}
              >
                {opt.icon && <span className="uk-dropdown-option-icon">{opt.icon}</span>}
                <span className="uk-dropdown-option-label">{opt.label}</span>
                {opt.value === value && <CheckIcon size={14} className="uk-dropdown-option-check" />}
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}
