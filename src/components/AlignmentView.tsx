import React from 'react'
import TopBar from './TopBar'
import CameraPanel from './CameraPanel'
import GuidancePanel from './GuidancePanel'
import AuditTrail, { AuditEntry } from './AuditTrail'
import AlertSystem, { Alert } from './AlertSystem'
import SMSSettings from './SMSSettings'
import AlignmentControls from './AlignmentControls'
import { AlignmentDebugEntry } from '../services/alignmentService'

interface AlignmentData {
  percentMatch: number
  masterId: string
  timestamp: string
  instructions: {
    moveRight: number
    moveUp: number
    rotateCCW: number
    moveCloser: number
  }
}

interface AlignmentViewProps {
  alignmentData: AlignmentData
  isLiveView: boolean
  auditEntries: AuditEntry[]
  alerts: Alert[]
  showSMSSettings: boolean
  showHeader?: boolean
  onToggleView: () => void
  onClearAuditHistory: () => void
  onExportAuditHistory: () => void
  onAcknowledgeAlert: (alertId: string) => void
  onDismissAlert: (alertId: string) => void
  onSendNotification: (alert: Alert) => void
  onToggleSound: () => void
  onOpenSMSSettings: () => void
  onCloseSMSSettings: () => void
  onOpenDashboard: () => void
  onBackToGrid?: () => void
  cameraId?: string
  cameraStreamUrl?: string
  alignmentLogs?: AlignmentDebugEntry[]
  // Real alignment props
  useRealAlignment?: boolean
  availableTemplates?: string[]
  selectedTemplate?: string
  onStartRealAlignment?: () => void
  onStopRealAlignment?: () => void
  onTemplateChange?: (templateId: string) => void
  onTemplateCaptured?: (templateId: string) => void
}

const AlignmentView: React.FC<AlignmentViewProps> = ({
  alignmentData,
  isLiveView,
  auditEntries,
  alerts,
  showSMSSettings,
  showHeader = true,
  onToggleView,
  onClearAuditHistory,
  onExportAuditHistory,
  onAcknowledgeAlert,
  onDismissAlert,
  onSendNotification,
  onToggleSound,
  onOpenSMSSettings,
  onCloseSMSSettings,
  onOpenDashboard,
  onBackToGrid,
  cameraId = 'default',
  cameraStreamUrl,
  alignmentLogs = [],
  // Real alignment props
  useRealAlignment,
  availableTemplates,
  selectedTemplate,
  onStartRealAlignment,
  onStopRealAlignment,
  onTemplateChange,
  onTemplateCaptured
}) => {
  const getMatchStatus = (percent: number) => {
    if (percent === 0 && alignmentData.masterId === 'N/A') return 'unknown'
    if (percent >= 90) return 'aligned'
    if (percent >= 70) return 'acceptable'
    return 'misaligned'
  }

  return (
    <div className="app">
      {showHeader && (
        <TopBar 
          percentMatch={alignmentData.percentMatch}
          masterId={alignmentData.masterId}
          timestamp={alignmentData.timestamp}
          status={getMatchStatus(alignmentData.percentMatch)}
          onOpenDashboard={onOpenDashboard}
          onBackToGrid={onBackToGrid}
        />
      )}
      
      <div className="main-content">
        <div className="left-panel">
          <CameraPanel 
            isLiveView={isLiveView}
            onToggleView={onToggleView}
            morphValue={0}
            percentMatch={alignmentData.percentMatch}
            cameraId={cameraId}
            streamUrl={cameraStreamUrl}
            templateId={selectedTemplate}
            onTemplateCaptured={onTemplateCaptured}
          />
          <div className="alignment-debug-panel">
            <div className="alignment-debug-header">Alignment Debug Log</div>
            <div className="alignment-debug-body">
              {alignmentLogs.length === 0 ? (
                <div className="alignment-debug-empty">No alignment activity yet.</div>
              ) : (
                alignmentLogs.slice(0, 20).map((entry, index) => (
                  <div key={`${entry.timestamp}-${index}`} className={`alignment-debug-entry ${entry.level}`}>
                    <div className="entry-meta">
                      <span className="entry-time">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                      <span className="entry-level">{entry.level.toUpperCase()}</span>
                    </div>
                    <div className="entry-message">{entry.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        
        <div className="right-panel">
          <GuidancePanel instructions={alignmentData.instructions} />
        </div>
      </div>

      {/* Alignment Controls */}
      {(onStartRealAlignment && onStopRealAlignment && onTemplateChange) && (
        <div className="alignment-controls-container">
          <AlignmentControls
            useRealAlignment={useRealAlignment || false}
            availableTemplates={availableTemplates || []}
            selectedTemplate={selectedTemplate || ''}
            onStartRealAlignment={onStartRealAlignment}
            onStopRealAlignment={onStopRealAlignment}
            onTemplateChange={onTemplateChange}
          />
        </div>
      )}

      <div className="bottom-panel">
        <div className="bottom-left">
          <AuditTrail 
            entries={auditEntries}
            onClearHistory={onClearAuditHistory}
            onExportHistory={onExportAuditHistory}
          />
        </div>
        
        <div className="bottom-right">
          <AlertSystem 
            alerts={alerts}
            onAcknowledgeAlert={onAcknowledgeAlert}
            onDismissAlert={onDismissAlert}
            onSendNotification={onSendNotification}
            soundEnabled={true}
            onToggleSound={onToggleSound}
            onOpenSMSSettings={onOpenSMSSettings}
          />
        </div>
      </div>

      <SMSSettings 
        isOpen={showSMSSettings}
        onClose={onCloseSMSSettings}
      />
    </div>
  )
}

export default AlignmentView
