import React from 'react'
import { motion } from 'framer-motion'
import { Clock, Hash, Grid3X3, ArrowLeft } from 'lucide-react'
import './TopBar.css'

interface TopBarProps {
  percentMatch: number
  masterId: string
  timestamp: string
  status: 'aligned' | 'acceptable' | 'misaligned' | 'unknown'
  onOpenDashboard?: () => void
  onBackToGrid?: () => void
}

const TopBar: React.FC<TopBarProps> = ({ percentMatch, masterId, timestamp, status, onOpenDashboard, onBackToGrid }) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'aligned': return '#137333'
      case 'acceptable': return '#ea8600'
      case 'misaligned': return '#d93025'
      case 'unknown': return '#5f6368'
      default: return '#5f6368'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'aligned': return 'Aligned'
      case 'acceptable': return 'Acceptable'
      case 'misaligned': return 'Misaligned'
      case 'unknown': return 'N/A'
      default: return 'Unknown'
    }
  }

  return (
    <div className="top-bar">
      <div className="top-bar-left">
        {onBackToGrid && (
          <button 
            className="back-to-grid-button"
            onClick={onBackToGrid}
            title="Back to Grid"
          >
            <ArrowLeft size={16} />
          </button>
        )}
        <div className="ford-logo">
          <span className="logo-text">FORD</span>
        </div>
        <div className="system-status">
          <div 
            className="status-indicator" 
            style={{ backgroundColor: getStatusColor(status) }}
          />
          <span className="status-text">{getStatusText(status)}</span>
        </div>
      </div>

      <div className="top-bar-center">
        <div className="match-gauge">
          <svg className="gauge-svg" viewBox="0 0 100 60">
            <path
              d="M 15 45 A 35 35 0 0 1 85 45"
              fill="none"
              stroke="#e8eaed"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <motion.path
              d="M 15 45 A 35 35 0 0 1 85 45"
              fill="none"
              stroke={getStatusColor(status)}
              strokeWidth="6"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: percentMatch / 100 }}
              transition={{ duration: 1, ease: "easeInOut" }}
            />
            <motion.line
              x1="50"
              y1="45"
              x2="50"
              y2="20"
              stroke="#202124"
              strokeWidth="3"
              strokeLinecap="round"
              initial={{ rotate: -90 }}
              animate={{ rotate: -90 + (percentMatch / 100) * 180 }}
              transition={{ duration: 1, ease: "easeInOut" }}
              transformOrigin="50px 45px"
            />
          </svg>
          <div className="gauge-text">
            <div className="percent-value">{Math.round(percentMatch)}%</div>
            <div className="percent-label">Match</div>
          </div>
        </div>
      </div>

          <div className="top-bar-right">
            <button 
              className="dashboard-button"
              onClick={onOpenDashboard}
              title="Open Dashboard"
            >
              <Grid3X3 size={16} />
              <span>Dashboard</span>
            </button>
            <div className="master-info">
              <Hash size={16} />
              <span>Master: {masterId}</span>
            </div>
            <div className="timestamp">
              <Clock size={16} />
              <span>{timestamp}</span>
            </div>
          </div>
    </div>
  )
}

export default TopBar
