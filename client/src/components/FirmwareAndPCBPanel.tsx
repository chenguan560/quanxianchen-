import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PCBLayout, Firmware } from '../types';
import PCBPanel from './PCBPanel';
import FirmwarePanel from './FirmwarePanel';

interface FirmwareAndPCBPanelProps {
  pcb?: PCBLayout | null;
  firmware?: Firmware | null;
}

export default function FirmwareAndPCBPanel({ pcb, firmware }: FirmwareAndPCBPanelProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'pcb' | 'firmware'>('pcb');

  const hasPCB = pcb && (pcb.components?.length || pcb.traces?.length);
  const hasFirmware = firmware && firmware.files?.length;

  // If only one type of data exists, just render that panel directly
  if (hasPCB && !hasFirmware) {
    return <PCBPanel pcb={pcb} />;
  }
  if (!hasPCB && hasFirmware) {
    return <FirmwarePanel firmware={firmware} />;
  }

  // Neither has data
  if (!hasPCB && !hasFirmware) {
    return (
      <div className="panel">
        <div className="panel-header">{t('panel.firmwareAndPCB')}</div>
        <div className="panel-body">
          <p style={{ color: 'var(--color-text-secondary)' }}>
            {t('pcb.noData')}
          </p>
        </div>
      </div>
    );
  }

  // Both have data — show tabs
  return (
    <div className="panel">
      <div className="panel-header">
        <span>{t('panel.firmwareAndPCB')}</span>
      </div>
      <div className="combined-tabs">
        <button
          className={`combined-tab ${activeTab === 'pcb' ? 'active' : ''}`}
          onClick={() => setActiveTab('pcb')}
        >
          {t('panel.pcbLayout')}
        </button>
        <button
          className={`combined-tab ${activeTab === 'firmware' ? 'active' : ''}`}
          onClick={() => setActiveTab('firmware')}
        >
          {t('panel.firmware')}
        </button>
      </div>
      <div className="combined-content">
        {activeTab === 'pcb' ? (
          <PCBPanel pcb={pcb!} />
        ) : (
          <FirmwarePanel firmware={firmware!} />
        )}
      </div>
    </div>
  );
}
