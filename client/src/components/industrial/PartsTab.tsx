import { useState, useMemo } from 'react';
import type { IndustrialProject, IndustrialPart } from '../../types';
import MechView3D from '../MechView3D';

interface PartsTabProps {
  project: IndustrialProject;
}

export default function PartsTab({ project }: PartsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'Electrical' | 'Mechanical'>('all');
  const [show3DView, setShow3DView] = useState(false);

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
    return list;
  }, [project.parts, searchQuery, categoryFilter]);

  const electricalParts = filteredParts.filter((part) => part.category === 'Electrical');
  const mechanicalParts = filteredParts.filter((part) => part.category === 'Mechanical');

  return (
    <>
      <div className="ind-card">
        <div className="ind-card-header">
          <span className="ind-card-title">零件与成本</span>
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
            <MechView3D
              components={project.mech.components}
              enclosure={project.mech.enclosure}
              dark={false}
              showGrid
              variant="solid"
              style={{ position: 'absolute', inset: 0 }}
            />
          </div>
        </div>
      )}

      <div className="ind-card">
        <table className="ind-table parts-table">
          <thead>
            <tr>
              <th>名称</th>
              <th>数量</th>
              <th>单位</th>
              <th>资料来源</th>
              <th className="text-right">小计</th>
            </tr>
          </thead>
          <tbody>
            {electricalParts.length > 0 && (
              <tr className="category-row">
                <td colSpan={5}>电气 ({electricalParts.length})</td>
              </tr>
            )}
            {electricalParts.map(renderPartRow)}

            {mechanicalParts.length > 0 && (
              <tr className="category-row">
                <td colSpan={5}>机械 ({mechanicalParts.length})</td>
              </tr>
            )}
            {mechanicalParts.map(renderPartRow)}

            <tr className="total-row">
              <td colSpan={4} style={{ fontSize: '0.9rem', fontWeight: 800 }}>总预估成本</td>
              <td className="text-right" style={{ fontSize: '0.9rem', fontWeight: 800 }}>
                ~${project.costSummary.grandTotal.toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );

  function renderPartRow(part: IndustrialPart) {
    return (
      <tr key={part.id}>
        <td>
          <div className="part-name-cell">
            <span className="part-icon">▣</span>
            <span>{part.name}</span>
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
    );
  }
}
