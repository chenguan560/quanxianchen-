import { useState, useMemo, useCallback } from 'react';
import type { IndustrialProject, IndustrialPart } from '../../types';
import MechView3D from '../MechView3D';
import ErrorBoundary from '../ErrorBoundary';
import { DocumentIcon } from '../icons';
import PartAvatar from './PartAvatar';
import SafeImage from '../SafeImage';
import { safeExternalUrl } from '../../utils/safeUrl';
import { toCsv } from '../../utils/csv';

interface PartsTabProps {
  project: IndustrialProject;
}

type SortKey = 'name' | 'qty' | 'unitPrice' | 'totalPrice' | 'category';

export default function PartsTab({ project }: PartsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'Electrical' | 'Mechanical'>('all');
  const [show3DView, setShow3DView] = useState(false);
  // setState updater 必须是纯函数（不得在其中调用其他 setState）。
  // sortKey 与 sortDir 存在相互依赖（同列翻转方向、换列重置方向），
  // 合并为单一状态对象，一次 setState 原子更新，避免两状态竞态。
  const [sort, setSort] = useState<{ key: SortKey | null; dir: 'asc' | 'desc' }>({ key: null, dir: 'asc' });
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSort = useCallback((key: SortKey) => {
    setSort(prev => {
      if (prev.key === key) {
        // 同列：升↔降 翻转
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      // 换列：新列默认升序
      return { key, dir: 'asc' };
    });
  }, []);

  const filteredParts = useMemo(() => {
    let list = project.parts ?? [];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((part) =>
        part.name.toLowerCase().includes(q) || part.category.toLowerCase().includes(q)
      );
    }
    if (categoryFilter !== 'all') {
      list = list.filter((part) => part.category === categoryFilter);
    }
    // Apply sorting
    if (sort.key) {
      list = [...list].sort((a, b) => {
        let cmp = 0;
        switch (sort.key) {
          case 'name': cmp = a.name.localeCompare(b.name); break;
          case 'qty': cmp = a.qty - b.qty; break;
          case 'unitPrice': cmp = a.unitPrice - b.unitPrice; break;
          case 'totalPrice': cmp = a.totalPrice - b.totalPrice; break;
          case 'category': cmp = a.category.localeCompare(b.category); break;
        }
        return sort.dir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [project.parts, searchQuery, categoryFilter, sort]);

  const electricalParts = filteredParts.filter((part) => part.category === 'Electrical');
  const mechanicalParts = filteredParts.filter((part) => part.category === 'Mechanical');

  const sortIndicator = (key: SortKey) => {
    if (sort.key !== key) return <span className="sort-arrow sort-arrow--none">▾</span>;
    return <span className={`sort-arrow ${sort.dir === 'asc' ? 'sort-arrow--asc' : 'sort-arrow--desc'}`}>▾</span>;
  };

  const exportCSV = useCallback(() => {
    const rows: Array<Array<string | number>> = [['Name', 'Category', 'Qty', 'Unit Price', 'Total Price', 'Sources']];
    filteredParts.forEach(p => {
      rows.push([
        p.name,
        p.category,
        String(p.qty),
        p.unitPrice.toFixed(2),
        p.totalPrice.toFixed(2),
        (p.sources || []).join('; ')
      ]);
    });
    // Add total row
    const total = filteredParts.reduce((s, p) => s + p.totalPrice, 0);
    rows.push(['', '', '', '', 'Total', total.toFixed(2)]);

    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parts-list-${project.title ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filteredParts, project.title]);

  const isEmpty = filteredParts.length === 0;

  return (
    <>
      <div className="ind-card">
        <div className={`ind-card-header ${isEmpty ? 'ind-card-header--flat' : ''}`}>
          <span className="ind-card-title">零件与成本</span>
          {!isEmpty && (
            <button className="btn-ind btn-ind--sm" onClick={exportCSV} title="导出 CSV">
              ⭳ CSV
            </button>
          )}
        </div>
        <div className="parts-topbar">
          <div className="parts-search-area" style={{ marginBottom: 0 }}>
            <div className="parts-search-wrapper">
              <span className="parts-search-icon">⌕</span>
              <input
                type="text"
                className="search-box"
                placeholder="寻找零件"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="parts-filter-row">
            <button className="btn-ind" onClick={() => setCategoryFilter(cat => cat === 'all' ? 'Electrical' : cat === 'Electrical' ? 'Mechanical' : 'all')}>
            类别：{categoryFilter === 'all' ? '全部' : categoryFilter === 'Electrical' ? '电气' : '机械'} {filteredParts.length}
          </button>
            <button className="btn-ind" onClick={() => setShow3DView(v => !v)}>{show3DView ? "关闭 3D" : "3D 视图"}</button>
          </div>
        </div>
      </div>

      {show3DView && (
        <div className="ind-card">
          <div className="ind-card-header">
            <span className="ind-card-title">部件 3D 布局</span>
          </div>
          <div className="mech-viewer" style={{ height: 420 }}>
            <ErrorBoundary>
              <MechView3D
                components={project.mech.components}
                enclosure={project.mech.enclosure}
                dark={false}
                showGrid
                variant="solid"
                style={{ position: 'absolute', inset: 0 }}
              />
            </ErrorBoundary>
          </div>
        </div>
      )}

      <div className="ind-card">
        {isEmpty ? (
          <div className="parts-empty">
            <div className="parts-empty-icon">🔍</div>
            <div className="parts-empty-title">没有找到匹配的零件</div>
            <div className="parts-empty-desc">
              {searchQuery || categoryFilter !== 'all'
                ? '试试调整搜索条件或筛选类别'
                : '项目中还没有添加零件'}
            </div>
          </div>
        ) : (
          <table className="ind-table parts-table">
            <thead>
              <tr>
                <th className="th-expand" />
                <th className="th-sortable" onClick={() => handleSort('name')}>
                  名称 {sortIndicator('name')}
                </th>
                <th className="th-sortable" onClick={() => handleSort('qty')}>
                  数量 {sortIndicator('qty')}
                </th>
                <th className="th-sortable" onClick={() => handleSort('unitPrice')}>
                  单位 {sortIndicator('unitPrice')}
                </th>
                <th>资料来源</th>
                <th className="th-sortable text-right" onClick={() => handleSort('totalPrice')}>
                  小计 {sortIndicator('totalPrice')}
                </th>
              </tr>
            </thead>
            <tbody>
              {electricalParts.length > 0 && (
                <tr className="category-row">
                  <td colSpan={6}>电气 ({electricalParts.length})</td>
                </tr>
              )}
              {electricalParts.flatMap(p => renderPartRow(p))}

              {mechanicalParts.length > 0 && (
                <tr className="category-row">
                  <td colSpan={6}>机械 ({mechanicalParts.length})</td>
                </tr>
              )}
              {mechanicalParts.flatMap(p => renderPartRow(p))}

              <tr className="total-row">
                <td colSpan={5} style={{ fontSize: '0.9rem', fontWeight: 800 }}>总预估成本</td>
                <td className="text-right" style={{ fontSize: '0.9rem', fontWeight: 800 }}>
                  ~${project.costSummary.grandTotal.toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </>
  );

  function renderPartRow(part: IndustrialPart): React.ReactNode[] {
    const isExpanded = expandedIds.has(part.id);
    const hasDetail = part.imageUrl || (part.sources && part.sources.length > 0) || part.datasheet;
    const rows: React.ReactNode[] = [
      <tr key={part.id} className={`part-row ${isExpanded ? 'part-row--expanded' : ''}`}>
        <td className="td-expand">
          {hasDetail && (
            <button
              className="expand-btn"
              onClick={() => toggleExpand(part.id)}
              aria-label={isExpanded ? '收起' : '展开'}
            >
              <span className={`expand-chevron ${isExpanded ? 'expand-chevron--open' : ''}`}>▸</span>
            </button>
          )}
        </td>
        <td>
          <div className="part-name-cell">
            <PartAvatar name={part.name} imageUrl={part.imageUrl} size={36} />
            <div className="part-name-info">
              <span>{part.name}</span>
              {part.datasheet && safeExternalUrl(part.datasheet) && (
                <a href={safeExternalUrl(part.datasheet)} target="_blank" rel="noopener noreferrer" className="part-datasheet-link" title="Datasheet"><DocumentIcon size={14} /></a>
              )}
            </div>
          </div>
        </td>
        <td>{part.qty}</td>
        <td>~${part.unitPrice.toFixed(2)}</td>
        <td>
          <div className="part-sources">
            {(part.sources || []).map((source, index) => (
              <span
                key={`${part.id}-${source}-${index}`}
                className={`part-source-tag${index === 0 ? ' current' : ''}`}
              >
                {source}
              </span>
            ))}
            {part.added && <span className="part-added">✓</span>}
          </div>
        </td>
        <td className="text-right">~${part.totalPrice.toFixed(2)}</td>
      </tr>
    ];

    if (isExpanded && hasDetail) {
      rows.push(
        <tr key={`${part.id}-detail`} className="part-detail-row">
          <td colSpan={6}>
            <div className="part-detail-content">
              {part.imageUrl && (
                <div className="part-detail-image">
                  <SafeImage src={part.imageUrl} alt={part.name} size={160} className="part-detail-img" />
                </div>
              )}
              {part.datasheet && safeExternalUrl(part.datasheet) && (
                <div className="part-detail-datasheet">
                  <a href={safeExternalUrl(part.datasheet)} target="_blank" rel="noopener noreferrer">
                    <DocumentIcon size={14} /> Datasheet
                  </a>
                </div>
              )}
              {part.sources && part.sources.length > 0 && (
                <div className="part-detail-sources">
                  <strong>全部来源：</strong>
                  <ul>
                    {part.sources.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </td>
        </tr>
      );
    }

    return rows;
  }
}
