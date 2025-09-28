import React from 'react'
import { motion } from 'framer-motion'
import { 
  ArrowRight, 
  ArrowLeft, 
  ArrowUp, 
  ArrowDown, 
  RotateCcw, 
  Move3D,
  Navigation
} from 'lucide-react'
import './GuidancePanel.css'

interface Instructions {
  moveRight: number
  moveUp: number
  rotateCCW: number
  moveCloser: number
}

interface GuidancePanelProps {
  instructions: Instructions
}

const GuidancePanel: React.FC<GuidancePanelProps> = ({ instructions }) => {
  // Check if all instructions are zero
  const allZero = instructions.moveRight === 0 && instructions.moveUp === 0 && 
                  instructions.rotateCCW === 0 && instructions.moveCloser === 0
  
  const instructionItems = [
    {
      id: 'right',
      icon: ArrowRight,
      label: 'Move Right',
      value: instructions.moveRight,
      unit: 'mm',
      color: '#1a73e8'
    },
    {
      id: 'up',
      icon: ArrowUp,
      label: 'Move Up',
      value: instructions.moveUp,
      unit: 'mm',
      color: '#1a73e8'
    },
    {
      id: 'rotate',
      icon: RotateCcw,
      label: 'Rotate CCW',
      value: instructions.rotateCCW,
      unit: '°',
      color: '#ea8600'
    },
    {
      id: 'closer',
      icon: Move3D,
      label: 'Move Closer',
      value: instructions.moveCloser,
      unit: 'mm',
      color: '#137333'
    }
  ]

  return (
    <div className="guidance-panel">
      <div className="guidance-header">
        <Navigation size={20} />
        <span>Movement Instructions</span>
      </div>

      <div className="instructions-container">
        {instructionItems.map((item, index) => (
          <motion.div
            key={item.id}
            className="instruction-item"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.1, duration: 0.3 }}
          >
            <div className="instruction-icon" style={{ color: item.color }}>
              <item.icon size={24} />
            </div>
            
            <div className="instruction-content">
              <div className="instruction-label">{item.label}</div>
              <div className="instruction-value">
                <span className="value-number">
                  {allZero ? 'N/A' : item.value}
                </span>
                <span className="value-unit">
                  {allZero ? '' : item.unit}
                </span>
              </div>
            </div>

            <div className="instruction-progress">
              <motion.div
                className="progress-bar"
                style={{ backgroundColor: item.color }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, (item.value / 10) * 100)}%` }}
                transition={{ delay: index * 0.1 + 0.2, duration: 0.5 }}
              />
            </div>
          </motion.div>
        ))}
      </div>

      <div className="rotation-dial-container">
        <div className="rotation-dial-header">
          <RotateCcw size={16} />
          <span>Rotation Preview</span>
        </div>
        
        <div className="rotation-dial">
          <svg viewBox="0 0 100 100" className="dial-svg">
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="#e8eaed"
              strokeWidth="4"
            />
            <motion.circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke="#ea8600"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 40}`}
              initial={{ strokeDashoffset: 2 * Math.PI * 40 }}
              animate={{ 
                strokeDashoffset: 2 * Math.PI * 40 * (1 - instructions.rotateCCW / 360)
              }}
              transition={{ duration: 1, ease: "easeInOut" }}
            />
            <circle
              cx="50"
              cy="50"
              r="4"
              fill="#202124"
            />
            <motion.line
              x1="50"
              y1="50"
              x2="50"
              y2="20"
              stroke="#202124"
              strokeWidth="2"
              strokeLinecap="round"
              initial={{ rotate: 0 }}
              animate={{ rotate: instructions.rotateCCW }}
              transition={{ duration: 1, ease: "easeInOut" }}
              transformOrigin="50px 50px"
            />
          </svg>
          
          <div className="dial-value">
            {instructions.rotateCCW.toFixed(1)}°
          </div>
        </div>
      </div>

      <div className="guidance-footer">
        <div className="guidance-tip">
          <div className="tip-icon">💡</div>
          <div className="tip-text">
            Follow the arrows and rotation dial to align your camera with the master reference.
          </div>
        </div>
      </div>
    </div>
  )
}

export default GuidancePanel
