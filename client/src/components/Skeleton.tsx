import type { CSSProperties, ReactNode } from 'react';
import './Skeleton.css';

/* ===================================================================
   Skeleton — 加载占位组件
   用于数据未就绪时的内容占位，替代"全程转圈"的整页 loading 交互
   （vibe-hub Skeleton 条款）：先渲染与目标内容同构的骨架结构，
   内容就绪后无缝替换，避免布局跳动。
   三个导出：
   - Skeleton        基础骨架块（text / circle / rect）
   - SkeletonList    列表骨架（行数可配，每行结构可自定义）
   - SkeletonPanel   面板骨架（标题条 + 内容块 + 可选行数）
   =================================================================== */

export interface SkeletonProps {
  /** 骨架形态：文本条 / 圆形 / 矩形，默认 text */
  variant?: 'text' | 'circle' | 'rect';
  /** 自定义宽度，数字按 px 处理，字符串原样传入 */
  width?: number | string;
  /** 自定义高度，数字按 px 处理，字符串原样传入 */
  height?: number | string;
  className?: string;
  style?: CSSProperties;
}

function px(value: number | string | undefined): string | undefined {
  if (value == null) return undefined;
  return typeof value === 'number' ? `${value}px` : value;
}

export default function Skeleton({
  variant = 'text',
  width,
  height,
  className,
  style,
}: SkeletonProps) {
  const sizeStyle: CSSProperties = {};
  const w = px(width);
  const h = px(height);
  if (w != null) sizeStyle.width = w;
  if (h != null) sizeStyle.height = h;

  return (
    <span
      aria-hidden="true"
      className={[
        'hf-skeleton',
        `hf-skeleton--${variant}`,
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ...sizeStyle, ...style }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* SkeletonList — 列表骨架                                             */
/* ------------------------------------------------------------------ */

export interface SkeletonListProps {
  /** 行数，默认 3 */
  rows?: number;
  /** 自定义每行结构，返回任意骨架组合；不传时使用默认行（圆形头像 + 两行文本） */
  renderRow?: (index: number) => ReactNode;
  className?: string;
}

export function SkeletonList({ rows = 3, renderRow, className }: SkeletonListProps) {
  return (
    <div
      className={['hf-skeleton-list', className ?? ''].filter(Boolean).join(' ')}
      role="status"
      aria-label="加载中"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="hf-skeleton-list-row">
          {renderRow ? renderRow(index) : <DefaultListRow />}
        </div>
      ))}
    </div>
  );
}

function DefaultListRow() {
  return (
    <>
      <Skeleton variant="circle" width={36} height={36} />
      <div className="hf-skeleton-list-lines">
        <Skeleton variant="text" width="55%" />
        <Skeleton variant="text" width="35%" />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* SkeletonPanel — 面板骨架（标题条 + 内容块）                          */
/* ------------------------------------------------------------------ */

export interface SkeletonPanelProps {
  /** 标题条宽度，默认 40% */
  titleWidth?: number | string;
  /** 内容文本行数，默认 3；传 children 时忽略 */
  lines?: number;
  /** 是否显示标题条，默认 true */
  showHeader?: boolean;
  /** 自定义内容区（如整块大矩形），优先于 lines */
  children?: ReactNode;
  className?: string;
}

export function SkeletonPanel({
  titleWidth = '40%',
  lines = 3,
  showHeader = true,
  children,
  className,
}: SkeletonPanelProps) {
  return (
    <div
      className={['hf-skeleton-panel', className ?? ''].filter(Boolean).join(' ')}
      role="status"
      aria-label="加载中"
    >
      {showHeader ? (
        <div className="hf-skeleton-panel-header">
          <Skeleton variant="text" width={titleWidth} />
          <Skeleton variant="rect" width={56} height={22} />
        </div>
      ) : null}
      <div className="hf-skeleton-panel-body">
        {children ??
          Array.from({ length: lines }, (_, index) => (
            <Skeleton
              key={index}
              variant="text"
              width={index === lines - 1 ? '60%' : '100%'}
            />
          ))}
      </div>
    </div>
  );
}
