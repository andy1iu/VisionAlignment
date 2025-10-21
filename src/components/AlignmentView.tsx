import React from 'react'
import TopBar from './TopBar'
import CameraPanel from './CameraPanel'
import SMSSettings from './SMSSettings'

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
  showSMSSettings: boolean
  showHeader?: boolean
  onToggleView: () => void
  onCloseSMSSettings: () => void
  onOpenDashboard: () => void
  onBackToGrid?: () => void
  cameraId?: string
  cameraStreamUrl?: string
  selectedTemplate?: string
  onTemplateCaptured?: (templateId: string) => void
}

const AlignmentView: React.FC<AlignmentViewProps> = ({
  alignmentData,
  isLiveView,
  showSMSSettings,
  showHeader = true,
  onToggleView,
  onCloseSMSSettings,
  onOpenDashboard,
  onBackToGrid,
  cameraId = 'default',
  cameraStreamUrl,
  selectedTemplate,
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
