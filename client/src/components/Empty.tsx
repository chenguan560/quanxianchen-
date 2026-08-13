import type { ReactNode } from 'react';
import './Empty.css';

export interface EmptyAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}

interface EmptyProps {
  /** 自定义图标节点，不传时显示默认占位图标 */
  icon?: ReactNode;
  /** 主标题 */
  title: string;
  /** 说明文字，支持任意 ReactNode */
  description?: ReactNode;
  /** 操作按钮列表，最多建议 2 个 */
  actions?: EmptyAction[];
  /** 紧凑模式（更小的内边距与图标，适合嵌入面板/表格内） */
  compact?: boolean;
  /** 附加类名 */
  className?: string;
}

export default function Empty({
  icon,
  title,
  description,
  actions = [],
  compact = false,
  className,
}: EmptyProps) {
  return (
    <div
      className={[
        'hf-empty',
        compact ? 'hf-empty--compact' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="status"
    >
      <div className="hf-empty-icon" aria-hidden="true">
        {icon ?? <DefaultEmptyIcon />}
      </div>
      <p className="hf-empty-title">{title}</p>
      {description ? <div className="hf-empty-desc">{description}</div> : null}
      {actions.length > 0 ? (
        <div className="hf-empty-actions">
          {actions.map((action, index) => (
            <button
              key={index}
              type="button"
              className={`hf-empty-action ${
                action.variant === 'primary' ? 'hf-empty-action--primary' : ''
              }`}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DefaultEmptyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 7 L12 2 L4 7 L4 17 L12 22 L20 17 Z" />
      <path d="M12 2 v20" />
      <path d="M4 7 l8 5 l8 -5" />
      <path d="M4 17 l8 -5" />
    </svg>
  );
}
