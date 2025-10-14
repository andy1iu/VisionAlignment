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
        <div className="full-width-panel">
          <CameraPanel
            isLiveView={isLiveView}
            onToggleView={onToggleView}
            morphValue={0}
            percentMatch={alignmentData.percentMatch}
            cameraId={cameraId}
            streamUrl={cameraStreamUrl}
            templateId={selectedTemplate}
            onTemplateCaptured={onTemplateCaptured}
            instructions={alignmentData.instructions}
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
