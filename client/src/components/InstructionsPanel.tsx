import { useTranslation } from 'react-i18next';
import type { Instructions } from '../types';
import { IconEmoji } from './icons/IconEmoji';

interface InstructionsPanelProps {
  instructions: Instructions;
}

export default function InstructionsPanel({ instructions }: InstructionsPanelProps) {
  const { t } = useTranslation();

  return (
    <div className="panel">
      <div className="panel-header">{t('panel.assemblyInstructions')}</div>
      <div className="panel-body">
        <div className="instructions-meta">
          <div className="instructions-meta-item">
            <span style={{ fontWeight: 600 }}>{t('instructions.estimatedTime')}:</span> {instructions.estimatedTime}
          </div>
          <div className="instructions-meta-item">
            <span style={{ fontWeight: 600 }}>{t('instructions.toolsNeeded')}:</span> {instructions.tools.join(', ')}
          </div>
        </div>

        <div className="instructions-list">
          {instructions.steps.map(step => (
            <div key={step.stepNumber} className="instruction-step">
              <div className="instruction-step-header">
                <span className="step-number">{step.stepNumber}</span>
                <span className="step-title">{step.title}</span>
                {step.duration && (
                  <span className="step-duration">{step.duration}</span>
                )}
              </div>
              <p className="step-description">{step.description}</p>
              {step.warnings && step.warnings.length > 0 && (
                <div className="step-warnings">
                  {step.warnings.map((w, i) => (
                    <span key={i} className="warning-tag"><IconEmoji name="warning" /> {w}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
