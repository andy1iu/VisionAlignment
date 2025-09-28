import React from 'react'
import { motion } from 'framer-motion'
import { Focus, Contrast, Sun, CheckCircle, AlertCircle, XCircle } from 'lucide-react'
import './HealthPanel.css'

interface Health {
  focus: 'good' | 'warning' | 'error'
  contrast: 'good' | 'warning' | 'error'
  lighting: 'good' | 'warning' | 'error'
}

interface HealthPanelProps {
  health: Health
}

const HealthPanel: React.FC<HealthPanelProps> = ({ health }) => {
  const healthItems = [
    {
      id: 'focus',
      label: 'Focus',
      status: health.focus,
      icon: Focus,
      descriptions: {
        good: 'Sharp',
        warning: 'Soft',
        error: 'Blurry'
      }
    },
    {
      id: 'contrast',
      label: 'Contrast',
      status: health.contrast,
      icon: Contrast,
      descriptions: {
        good: 'Good',
        warning: 'Weak',
        error: 'Unacceptable'
      }
    },
    {
      id: 'lighting',
      label: 'Lighting',
      status: health.lighting,
      icon: Sun,
      descriptions: {
        good: 'Balanced',
        warning: 'Dim',
        error: 'Harsh'
      }
    }
  ]

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'good': return CheckCircle
      case 'warning': return AlertCircle
      case 'error': return XCircle
      default: return AlertCircle
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'good': return '#137333'
      case 'warning': return '#ea8600'
      case 'error': return '#d93025'
      default: return '#5f6368'
    }
  }

  return (
    <div className="health-panel">
      <div className="health-header">
        <div className="health-title">
          <div className="health-icon">⚕️</div>
          <span>Master Health</span>
        </div>
      </div>

      <div className="health-indicators">
        {healthItems.map((item, index) => {
          const StatusIcon = getStatusIcon(item.status)
          const ItemIcon = item.icon
          const statusColor = getStatusColor(item.status)

          return (
            <motion.div
              key={item.id}
              className="health-indicator"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.1, duration: 0.3 }}
            >
              <div className="indicator-icon">
                <ItemIcon size={20} />
              </div>
              
              <div className="indicator-content">
                <div className="indicator-label">{item.label}</div>
                <div 
                  className="indicator-status"
                  style={{ color: statusColor }}
                >
                  {item.descriptions[item.status]}
                </div>
              </div>

              <div className="indicator-status-icon">
                <StatusIcon 
                  size={20} 
                  color={statusColor}
                />
              </div>
            </motion.div>
          )
        })}
      </div>

      <div className="health-summary">
        <div className="summary-text">
          {Object.values(health).every(status => status === 'good') ? (
            <span className="summary-good">All systems optimal</span>
          ) : (
            <span className="summary-warning">Check highlighted issues</span>
          )}
        </div>
      </div>
    </div>
  )
}

export default HealthPanel
