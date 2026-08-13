import { Link, useNavigate } from 'react-router-dom';
import type { MouseEvent, ReactNode } from 'react';
import Dropdown from './Dropdown';
import './Breadcrumb.css';

export interface BreadcrumbItem {
  label: ReactNode;
  /** 站内路由地址（存在则渲染为可点击链接） */
  href?: string;
  /** 项前图标（可选） */
  icon?: ReactNode;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  /** 分隔符，默认 "/" */
  separator?: ReactNode;
  /** 超过该数量折叠中间项为 "…" 下拉，默认 6；设为 0 禁用折叠 */
  maxItems?: number;
  /** 导航无障碍标签（多语言场景由调用方传翻译结果），默认 "面包屑导航" */
  ariaLabel?: string;
  className?: string;
  /** 点击任意项（含折叠菜单中的项）时回调；不阻止默认跳转 */
  onNavigate?: (item: BreadcrumbItem, index: number) => void;
}

/**
 * 通用面包屑导航。末项为当前页（不可点击），超长自动折叠为省略号 + 下拉菜单。
 * 类名前缀 uk-，CSS 变量同时兼容 App.css 与 industrial 两套主题。
 */
export default function Breadcrumb({
  items,
  separator = '/',
  maxItems = 6,
  ariaLabel = '面包屑导航',
  className,
  onNavigate,
}: BreadcrumbProps) {
  const navigate = useNavigate();
  const count = items.length;

  const collapsed = maxItems >= 2 && count > maxItems;
  const tailVisible = Math.max(0, maxItems - 2);
  const hiddenStart = collapsed ? 1 : 0;
  const hiddenEnd = collapsed ? count - 1 - tailVisible : 0;
  const hiddenItems = collapsed ? items.slice(hiddenStart, hiddenEnd) : [];
  const visibleItems = collapsed ? [items[0], ...items.slice(hiddenEnd)] : items;

  const handleVisibleClick =
    (item: BreadcrumbItem, index: number) => (e: MouseEvent<HTMLAnchorElement>) => {
      e.stopPropagation();
      onNavigate?.(item, index);
    };

  const handleCollapsedSelect = (value: string | number) => {
    const index = Number(value);
    const item = items[index];
    if (!item) return;
    onNavigate?.(item, index);
    // 折叠项无法渲染 <Link>，此处兜底跳转
    if (item.href) navigate(item.href);
  };

  return (
    <nav aria-label={ariaLabel} className={`uk-breadcrumb${className ? ` ${className}` : ''}`}>
      <ol className="uk-breadcrumb-list">
        {visibleItems.map((item, i) => {
          const globalIndex = collapsed && i > 0 ? hiddenEnd + (i - 1) : i;
          const isLast = i === visibleItems.length - 1;
          return (
            <li key={globalIndex} className="uk-breadcrumb-item">
              {item.icon && <span className="uk-breadcrumb-icon">{item.icon}</span>}
              {isLast ? (
                <span className="uk-breadcrumb-current" aria-current="page">
                  {item.label}
                </span>
              ) : item.href ? (
                <Link
                  to={item.href}
                  className="uk-breadcrumb-link"
                  onClick={handleVisibleClick(item, globalIndex)}
                >
                  {item.label}
                </Link>
              ) : (
                <span className="uk-breadcrumb-text">{item.label}</span>
              )}
              {!isLast && (
                <span className="uk-breadcrumb-separator" aria-hidden="true">
                  {separator}
                </span>
              )}
            </li>
          );
        })}

        {collapsed && hiddenItems.length > 0 && (
          <li className="uk-breadcrumb-item">
            <Dropdown
              trigger="…"
              ariaLabel="更多路径"
              placement="bottom-start"
              options={hiddenItems.map((item, i) => ({
                value: hiddenStart + i,
                label: item.label,
                icon: item.icon,
              }))}
              onChange={handleCollapsedSelect}
            />
          </li>
        )}
      </ol>
    </nav>
  );
}
