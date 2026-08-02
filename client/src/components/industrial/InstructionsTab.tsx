import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IndustrialProject } from '../../types';
import { IconEmoji } from '../icons/IconEmoji';
import { proxyImage } from '../../utils/imageProxy';
import SafeImage from '../SafeImage';

interface InstructionsTabProps {
  project: IndustrialProject;
}

export default function InstructionsTab({ project }: InstructionsTabProps) {
  const { t } = useTranslation();
  const [openSteps, setOpenSteps] = useState<number[]>([1, 2]);
  const [previewStep, setPreviewStep] = useState<number | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const toggleStep = (stepNumber: number) => {
    setOpenSteps((prev) =>
      prev.includes(stepNumber)
        ? prev.filter((item) => item !== stepNumber)
        : [...prev, stepNumber]
    );
  };

  return (
    <div className="ind-card">
      <div className="ind-card-header">
        <span className="ind-card-title">{t('industrial.instructions.title')}</span>
        <div className="instructions-progress">{t('industrial.instructions.progress', { current: 8, total: 26 })}</div>
      </div>
      <div className="instructions-breadcrumb">{t('industrial.instructions.breadcrumb')}</div>
      {(project.tools || project.estimatedTime) && (
        <div className="instructions-meta">
          {project.tools && project.tools.length > 0 && (
            <div className="instructions-tools">
              <strong>{t('industrial.instructions.toolsLabel')}</strong> {project.tools.join('、')}
            </div>
          )}
          {project.estimatedTime && (
            <div className="instructions-time">
              <strong>{t('industrial.instructions.timeLabel')}</strong> {project.estimatedTime}
            </div>
          )}
        </div>
      )}
      <div className="instructions-list">
        {project.instructions.map((step) => (
          <div key={step.stepNumber} className="instruction-step">
            <div className="step-number">{step.stepNumber}</div>
            <div className="step-body">
              <button className="instruction-toggle" onClick={() => toggleStep(step.stepNumber)}>
                <h4>{step.stepNumber}. {step.title}</h4>
                <span>{openSteps.includes(step.stepNumber) ? '−' : '+'}</span>
              </button>
              {openSteps.includes(step.stepNumber) && (
                <>
                  {step.duration && <div className="step-duration"><IconEmoji name="clock" /> {step.duration}</div>}
                  <p>{step.description}</p>
                  {step.imageUrl && (
                    <div className="instruction-thumbnail-row">
                      <SafeImage
                        src={step.imageUrl}
                        alt={t('industrial.instructions.stepThumbAlt', { n: step.stepNumber })}
                        size={40}
                        className="instruction-thumbnail"
                        style={{ width: 80, height: 56 }}
                        proxyOptions={{ w: 480 }}
                      />
                      <button className="btn-ind btn-sm" onClick={() => { setPreviewFailed(false); setPreviewStep(step.stepNumber); }}>{t('industrial.instructions.viewLarge')}</button>
                    </div>
                  )}
                  {step.warnings && step.warnings.length > 0 && (
                    <div className="warnings">
                      {step.warnings.map((warning, index) => (
                        <span key={index} className="warning-tag"><IconEmoji name="warning" /> {warning}</span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="instructions-footer">{t('industrial.instructions.pdfPage', { current: 8, total: 26 })}</div>
      {previewStep !== null && (
        <div className="modal-overlay" onClick={() => setPreviewStep(null)}>
          <div className="modal-content image-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{t('industrial.instructions.stepLargeTitle', { n: previewStep })}</h3>
              <button className="btn-ind btn-sm" onClick={() => setPreviewStep(null)}>{t('industrial.instructions.close')}</button>
            </div>
            <div className="image-preview-body">
              {(() => {
                const step = project.instructions.find(s => s.stepNumber === previewStep);
                return step?.imageUrl && !previewFailed ? (
                  <img src={proxyImage(step.imageUrl, { w: 1200 })} alt={t('industrial.instructions.stepDetailedAlt', { n: previewStep })} style={{ maxWidth: '100%', maxHeight: 400, objectFit: 'contain' }} onError={() => setPreviewFailed(true)} />
                ) : (
                  <div className="placeholder-3d" style={{ height: 400 }}>
                    <div className="icon">&#x2b21;</div>
                    <p>{t('industrial.instructions.stepDetailedAlt', { n: previewStep })}</p>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
