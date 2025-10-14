import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RotateCw,
  CheckCircle2,
  Target,
  Award
} from 'lucide-react'
import './AlignmentGameOverlay.css'

interface Instructions {
  moveRight: number
  moveUp: number
  rotateCCW: number
  moveCloser: number
}

interface AlignmentGameOverlayProps {
  instructions: Instructions
  percentMatch: number
  isActive: boolean
}

interface Milestone {
  id: string
  title: string
  icon: typeof CheckCircle2
  threshold: number
  unlocked: boolean
}

const AlignmentGameOverlay: React.FC<AlignmentGameOverlayProps> = ({
  instructions,
  percentMatch,
  isActive
}) => {
  const [qualityScore, setQualityScore] = useState(0)
  const [lastMatch, setLastMatch] = useState(0)
  const [milestones, setMilestones] = useState<Milestone[]>([
    { id: 'acceptable', title: 'Acceptable Range', icon: CheckCircle2, threshold: 70, unlocked: false },
    { id: 'optimal', title: 'Optimal Alignment', icon: Target, threshold: 90, unlocked: false },
    { id: 'precision', title: 'Precision Achieved', icon: Award, threshold: 99, unlocked: false }
  ])
  const [newMilestone, setNewMilestone] = useState<Milestone | null>(null)

  // Calculate quality score when alignment improves
  useEffect(() => {
    if (percentMatch > lastMatch && percentMatch > 0) {
      const improvement = percentMatch - lastMatch
      const points = Math.round(improvement * 10)
      setQualityScore(prev => prev + points)
    }

    setLastMatch(percentMatch)
  }, [percentMatch])

  // Check for milestones
  useEffect(() => {
    setMilestones(prev => {
      const updated = prev.map(milestone => {
        if (!milestone.unlocked && percentMatch >= milestone.threshold) {
          setNewMilestone(milestone)
          setTimeout(() => setNewMilestone(null), 3000)
          return { ...milestone, unlocked: true }
        }
        return milestone
      })
      return updated
    })
  }, [percentMatch])

  // Calculate arrow directions and sizes based on instructions
  const getArrowSize = (value: number) => {
    const absValue = Math.abs(value)
    if (absValue < 1) return 'small'
    if (absValue < 5) return 'medium'
    return 'large'
  }

  const shouldShowArrow = (value: number) => Math.abs(value) > 0.1

  // Determine alignment status color
  const getStatusColor = () => {
    if (percentMatch >= 90) return '#137333' // Green
    if (percentMatch >= 70) return '#ea8600' // Orange
    return '#d93025' // Red
  }

  if (!isActive) return null

  return (
    <div className="alignment-game-overlay">
      {/* Progress Ring */}
      <div className="progress-ring-container">
        <svg className="progress-ring" width="100" height="100" viewBox="0 0 100 100">
          <g transform="rotate(-90 50 50)">
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke="rgba(0, 0, 0, 0.1)"
              strokeWidth="3"
            />
            <motion.circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke={getStatusColor()}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 44}`}
              initial={{ strokeDashoffset: 2 * Math.PI * 44 }}
              animate={{
                strokeDashoffset: 2 * Math.PI * 44 * (1 - percentMatch / 100)
              }}
              transition={{ duration: 0.5, ease: 'easeInOut' }}
            />
          </g>
          <text
            x="50"
            y="55"
            textAnchor="middle"
            fill="#202124"
            fontSize="20"
            fontWeight="bold"
          >
            {Math.round(percentMatch)}%
          </text>
        </svg>
        <div className="quality-score-label">Quality Score: {qualityScore.toFixed(0)}</div>
      </div>

      {/* Consolidated Instructions Panel */}
      <motion.div
        className="instructions-panel"
        initial={{ x: 20, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
      >
        <div className="instructions-header">
          <Target size={16} />
          <span>Alignment Adjustments</span>
        </div>
        <div className="instructions-list">
          {/* Horizontal Movement */}
          {shouldShowArrow(instructions.moveRight) && (
            <div className="instruction-row">
              <div className="instruction-icon horizontal">
                {instructions.moveRight > 0 ? (
                  <ArrowRight size={20} />
                ) : (
                  <ArrowLeft size={20} />
                )}
              </div>
              <div className="instruction-details">
                <div className="instruction-name">
                  {instructions.moveRight > 0 ? 'Move Right' : 'Move Left'}
                </div>
                <div className="instruction-value">
                  {Math.abs(instructions.moveRight).toFixed(2)} mm
                </div>
              </div>
            </div>
          )}

          {/* Vertical Movement */}
          {shouldShowArrow(instructions.moveUp) && (
            <div className="instruction-row">
              <div className="instruction-icon horizontal">
                {instructions.moveUp > 0 ? (
                  <ArrowUp size={20} />
                ) : (
                  <ArrowDown size={20} />
                )}
              </div>
              <div className="instruction-details">
                <div className="instruction-name">
                  {instructions.moveUp > 0 ? 'Move Up' : 'Move Down'}
                </div>
                <div className="instruction-value">
                  {Math.abs(instructions.moveUp).toFixed(2)} mm
                </div>
              </div>
            </div>
          )}

          {/* Rotation */}
          {shouldShowArrow(instructions.rotateCCW) && (
            <div className="instruction-row">
              <div className="instruction-icon rotation">
                {instructions.rotateCCW > 0 ? (
                  <RotateCcw size={20} />
                ) : (
                  <RotateCw size={20} />
                )}
              </div>
              <div className="instruction-details">
                <div className="instruction-name">
                  {instructions.rotateCCW > 0 ? 'Rotate CCW' : 'Rotate CW'}
                </div>
                <div className="instruction-value">
                  {Math.abs(instructions.rotateCCW).toFixed(2)}°
                </div>
              </div>
            </div>
          )}

          {/* Depth/Closer */}
          {shouldShowArrow(instructions.moveCloser) && (
            <div className="instruction-row">
              <div className="instruction-icon depth">
                <div className="depth-rings-small">
                  <div className="ring" />
                  <div className="ring" />
                </div>
              </div>
              <div className="instruction-details">
                <div className="instruction-name">
                  {instructions.moveCloser > 0 ? 'Move Closer' : 'Move Farther'}
                </div>
                <div className="instruction-value">
                  {Math.abs(instructions.moveCloser).toFixed(2)} mm
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Visual Direction Indicators on Feed - Modern Cross Layout */}
      {/* NOTE: Arrows show OFFSET direction (opposite of correction needed) */}
      <div className="visual-indicators-modern">
        {/* Left Arrow - shows when object needs to move RIGHT (object appears left of target) */}
        {shouldShowArrow(instructions.moveRight) && instructions.moveRight > 0 && (
          <motion.div
            className="modern-arrow-container left"
            animate={{ x: [0, -8, 0], opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow"></div>
              <ArrowLeft size={32} strokeWidth={2.5} />
            </div>
            <div className="arrow-value">{Math.abs(instructions.moveRight).toFixed(1)} mm</div>
          </motion.div>
        )}

        {/* Right Arrow - shows when object needs to move LEFT (object appears right of target) */}
        {shouldShowArrow(instructions.moveRight) && instructions.moveRight < 0 && (
          <motion.div
            className="modern-arrow-container right"
            animate={{ x: [0, 8, 0], opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow"></div>
              <ArrowRight size={32} strokeWidth={2.5} />
            </div>
            <div className="arrow-value">{Math.abs(instructions.moveRight).toFixed(1)} mm</div>
          </motion.div>
        )}

        {/* Down Arrow - shows when object needs to move UP (object appears below target) */}
        {shouldShowArrow(instructions.moveUp) && instructions.moveUp > 0 && (
          <motion.div
            className="modern-arrow-container down"
            animate={{ y: [0, 8, 0], opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow"></div>
              <ArrowDown size={32} strokeWidth={2.5} />
            </div>
            <div className="arrow-value">{Math.abs(instructions.moveUp).toFixed(1)} mm</div>
          </motion.div>
        )}

        {/* Up Arrow - shows when object needs to move DOWN (object appears above target) */}
        {shouldShowArrow(instructions.moveUp) && instructions.moveUp < 0 && (
          <motion.div
            className="modern-arrow-container up"
            animate={{ y: [0, -8, 0], opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow"></div>
              <ArrowUp size={32} strokeWidth={2.5} />
            </div>
            <div className="arrow-value">{Math.abs(instructions.moveUp).toFixed(1)} mm</div>
          </motion.div>
        )}

        {/* Rotation Indicator - shows current offset direction */}
        {shouldShowArrow(instructions.rotateCCW) && (
          <motion.div
            className="modern-arrow-container rotate"
            animate={{
              rotate: instructions.rotateCCW > 0 ? [0, 10, 0] : [0, -10, 0],
              opacity: [0.7, 1, 0.7]
            }}
            transition={{ repeat: Infinity, duration: 2.5, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow rotation-glow"></div>
              {instructions.rotateCCW > 0 ? (
                <RotateCcw size={28} strokeWidth={2.5} />
              ) : (
                <RotateCw size={28} strokeWidth={2.5} />
              )}
            </div>
            <div className="arrow-value">{Math.abs(instructions.rotateCCW).toFixed(1)}°</div>
          </motion.div>
        )}
      </div>

      {/* Milestone Notification */}
      <AnimatePresence>
        {newMilestone && (
          <motion.div
            className="milestone-popup"
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -50, opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="milestone-content">
              <newMilestone.icon size={24} />
              <div className="milestone-text">
                <div className="milestone-title">Milestone Reached</div>
                <div className="milestone-name">{newMilestone.title}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Milestone Badges Display */}
      <div className="milestones-bar">
        {milestones.map(milestone => (
          <motion.div
            key={milestone.id}
            className={`milestone-badge ${milestone.unlocked ? 'unlocked' : 'locked'}`}
            whileHover={{ scale: 1.05 }}
            title={`${milestone.title} (${milestone.threshold}%)`}
          >
            <milestone.icon size={18} />
          </motion.div>
        ))}
      </div>

      {/* Precision Status */}
      {percentMatch >= 99 && (
        <motion.div
          className="precision-status"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          <div className="precision-text">
            <CheckCircle2 size={20} />
            <span>Precision Alignment Achieved</span>
          </div>
        </motion.div>
      )}
    </div>
  )
}

export default AlignmentGameOverlay
