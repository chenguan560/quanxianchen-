import type { IndustrialProject } from '../../types';
import MechView3DExplode from '../MechView3DExplode.poc';

interface MechTabProps {
  project: IndustrialProject;
}

export default function MechTab({ project }: MechTabProps) {
  return (
    <div className="mech-layout">
      <div className="ind-card mech-sidebar">
        <div className="ind-card-header">
          <span className="ind-card-title">3D机甲视角</span>
        </div>
        <div className="mech-tree">
          <div className="mech-tree-group">
            <div className="mech-tree-title">主控单元</div>
            <div className="mech-tree-item">主控 MCU</div>
          </div>
          <div className="mech-tree-group">
            <div className="mech-tree-title">传感器</div>
            {project.mech.components.slice(0, 3).map((comp) => (
              <div key={comp.id} className="mech-tree-item">{comp.name}</div>
            ))}
          </div>
          <div className="mech-tree-group">
            <div className="mech-tree-title">执行器</div>
            {project.mech.components.slice(3).map((comp) => (
              <div key={comp.id} className="mech-tree-item">{comp.name}</div>
            ))}
          </div>
        </div>
      </div>

      <div className="ind-card mech-main-card">
        <div className="ind-card-header">
          <span className="ind-card-title">透明外壳 3D 爆炸图</span>
        </div>
        <div className="mech-viewer mech-viewer--axes">
          <div className="mech-axis axis-x">X</div>
          <div className="mech-axis axis-y">Y</div>
          <div className="mech-axis axis-z">Z</div>
          <MechView3DExplode
            components={project.mech.components}
            enclosure={project.mech.enclosure}
            dark={false}
            showGrid
            variant="solid"
            transparentMode
            style={{ position: 'absolute', inset: 0 }}
          />
        </div>
      </div>
    </div>
  );
}
