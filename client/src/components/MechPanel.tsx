import { useTranslation } from 'react-i18next';
import type { Mech } from '../types';
import MechView3D from './MechView3D';

interface MechPanelProps {
  mech: Mech;
}

export default function MechPanel({ mech }: MechPanelProps) {
  const { t } = useTranslation();

  return (
    <div className="panel">
      <div className="panel-header">{t('panel.mechanicalLayout')}</div>
      <div className="panel-body" style={{ padding: 0 }}>
        <div className="mech-container">
          <MechView3D
            components={mech.components}
            enclosure={mech.enclosure}
            dark
            showGrid
            variant="wireframe"
          />
        </div>
      </div>
    </div>
  );
}
