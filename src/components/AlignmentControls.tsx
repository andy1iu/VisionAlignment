import React from 'react';
import './AlignmentControls.css';

interface AlignmentControlsProps {
  useRealAlignment: boolean;
  availableTemplates: string[];
  selectedTemplate: string;
  onStartRealAlignment: () => void;
  onStopRealAlignment: () => void;
  onTemplateChange: (templateId: string) => void;
}

const AlignmentControls: React.FC<AlignmentControlsProps> = ({
  useRealAlignment,
  availableTemplates,
  selectedTemplate,
  onStartRealAlignment,
  onStopRealAlignment,
  onTemplateChange
}) => {
  return (
    <div className="alignment-controls">
      <div className="alignment-controls-header">
        <h3>Real-Time Alignment Detection</h3>
        <div className="alignment-status">
          <div className={`status-indicator ${useRealAlignment ? 'active' : 'inactive'}`}></div>
          <span>{useRealAlignment ? 'ACTIVE' : 'INACTIVE'}</span>
        </div>
      </div>

      <div className="alignment-controls-content">
        <div className="template-selection">
          <label htmlFor="template-select">Template:</label>
          <select
            id="template-select"
            value={selectedTemplate}
            onChange={(e) => onTemplateChange(e.target.value)}
            disabled={useRealAlignment}
          >
            {availableTemplates.length === 0 ? (
              <option value="N/A">No templates available</option>
            ) : (
              availableTemplates.map(template => (
                <option key={template} value={template}>
                  {template}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="alignment-actions">
          {!useRealAlignment ? (
            <button
              className="start-alignment-btn"
              onClick={onStartRealAlignment}
              disabled={!selectedTemplate || selectedTemplate === 'N/A' || availableTemplates.length === 0}
            >
              Start Real-Time Detection
            </button>
          ) : (
            <button
              className="stop-alignment-btn"
              onClick={onStopRealAlignment}
            >
              Stop Detection
            </button>
          )}
        </div>

        <div className="alignment-info">
          <div className="info-item">
            <span className="info-label">Method:</span>
            <span className="info-value">Hybrid (Template + SIFT)</span>
          </div>
          <div className="info-item">
            <span className="info-label">Update Rate:</span>
            <span className="info-value">1 Hz</span>
          </div>
          <div className="info-item">
            <span className="info-label">Templates:</span>
            <span className="info-value">{availableTemplates.length} available</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AlignmentControls;
