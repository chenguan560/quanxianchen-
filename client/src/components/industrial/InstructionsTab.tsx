import { useState } from 'react';
import type { IndustrialProject } from '../../types';

interface InstructionsTabProps {
  project: IndustrialProject;
}

export default function InstructionsTab({ project }: InstructionsTabProps) {
  const [openSteps, setOpenSteps] = useState<number[]>([1, 2]);
  const [previewStep, setPreviewStep] = useState<number | null>(null);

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
        <span className="ind-card-title">说明书</span>
        <div className="instructions-progress">8 / 26</div>
      </div>
      <div className="instructions-breadcrumb">工具与制造 &gt; 材料 &gt; 说明书</div>
      {(project.tools || project.estimatedTime) && (
        <div className="instructions-meta">
          {project.tools && project.tools.length > 0 && (
            <div className="instructions-tools">
              <strong>所需工具：</strong> {project.tools.join('、')}
            </div>
          )}
          {project.estimatedTime && (
            <div className="instructions-time">
              <strong>预计耗时：</strong> {project.estimatedTime}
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
                  {step.duration && <div className="step-duration">⏱ {step.duration}</div>}
                  <p>{step.description}</p>
                  <div className="instruction-thumbnail-row">
                    <div className="instruction-thumbnail">部件图</div>
                    <button className="btn-ind btn-sm" onClick={() => setPreviewStep(step.stepNumber)}>查看大图</button>
                  </div>
                  {step.warnings && step.warnings.length > 0 && (
                    <div className="warnings">
                      {step.warnings.map((warning, index) => (
                        <span key={index} className="warning-tag">⚠ {warning}</span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="instructions-footer">PDF 页码：8 / 26</div>
      {previewStep !== null && (
        <div className="modal-overlay" onClick={() => setPreviewStep(null)}>
          <div className="modal-content image-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>步骤 {previewStep} 大图</h3>
              <button className="btn-ind btn-sm" onClick={() => setPreviewStep(null)}>关闭</button>
            </div>
            <div className="image-preview-body">
              <div className="placeholder-3d" style={{ height: 400 }}>
                <div className="icon">&#x2b21;</div>
                <p>步骤 {previewStep} 详细示意图</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
