import { useTranslation } from 'react-i18next';
import type { HardwareProject } from '../../types';
import CollapsibleSection from './CollapsibleSection';
import { IconEmoji } from '../icons/IconEmoji';
import WiringPanel from '../WiringPanel';
import MechPanel from '../MechPanel';
import PCBPanel from '../PCBPanel';
import AssemblyInstructionsPanel from '../AssemblyInstructionsPanel';

interface DevelopmentTabProps {
  project: HardwareProject;
}

export default function DevelopmentTab({ project }: DevelopmentTabProps) {
  const { t } = useTranslation();

  const hasWiring = project.wiring?.connections && project.wiring.connections.length > 0;
  const hasMech = project.mech?.components && project.mech.components.length > 0;
  const hasPCB = project.pcb?.components && project.pcb.components.length > 0;
  const hasInstructions = project.instructions?.steps && project.instructions.steps.length > 0;

  if (!hasWiring && !hasMech && !hasPCB && !hasInstructions) {
    return (
      <div className="tab-empty-state">
        <div className="tab-empty-icon"><IconEmoji name="bolt" /></div>
        <p>{t('developmentTab.noData')}</p>
      </div>
    );
  }

  return (
    <div className="tab-content">
      {/* Wiring Diagram */}
      {hasWiring && (
        <CollapsibleSection title={t('panel.wiringDiagram')} defaultOpen>
          <WiringPanel wiring={project.wiring} />
        </CollapsibleSection>
      )}

      {/* 3D Mechanical Layout */}
      {hasMech && (
        <CollapsibleSection title={t('panel.mechanicalLayout')} defaultOpen>
          <MechPanel mech={project.mech} />
        </CollapsibleSection>
      )}

      {/* PCB Layout */}
      {hasPCB && (
        <CollapsibleSection title={t('panel.pcbLayout')} defaultOpen={false}>
          <PCBPanel pcb={project.pcb!} />
        </CollapsibleSection>
      )}

      {/* Assembly Instructions */}
      {hasInstructions && (
        <CollapsibleSection title={t('panel.assemblyInstructions')} defaultOpen>
          <AssemblyInstructionsPanel instructions={project.instructions} />
        </CollapsibleSection>
      )}
    </div>
  );
}
