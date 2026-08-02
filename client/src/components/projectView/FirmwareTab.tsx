import { useTranslation } from 'react-i18next';
import type { HardwareProject } from '../../types';
import CollapsibleSection from './CollapsibleSection';
import { IconEmoji } from '../icons/IconEmoji';
import FirmwarePanel from '../FirmwarePanel';

interface FirmwareTabProps {
  project: HardwareProject;
}

export default function FirmwareTab({ project }: FirmwareTabProps) {
  const { t } = useTranslation();

  const fw = project.firmware;
  const hasFirmware = fw?.files && fw.files.length > 0;

  if (!hasFirmware) {
    return (
      <div className="tab-empty-state">
        <div className="tab-empty-icon"><IconEmoji name="device" /></div>
        <p>{t('firmwareTab.noData')}</p>
      </div>
    );
  }

  return (
    <div className="tab-content">
      <CollapsibleSection title={t('panel.firmware')} defaultOpen>
        <FirmwarePanel firmware={fw} />
      </CollapsibleSection>
    </div>
  );
}
