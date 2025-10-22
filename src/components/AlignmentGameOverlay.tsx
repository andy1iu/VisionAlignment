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
  Award,
  Maximize2,
  Minimize2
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
      </div>

      {/* Visual Direction Indicators on Feed - Modern Cross Layout */}
      {/* Arrows show CORRECTION direction (where to move the object) */}
      <div className="visual-indicators-modern">
        {/* Right Arrow - show when moveRight is positive (need to move RIGHT) */}
        {shouldShowArrow(instructions.moveRight) && instructions.moveRight > 0 && (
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

        {/* Left Arrow - show when moveRight is negative (need to move LEFT) */}
        {shouldShowArrow(instructions.moveRight) && instructions.moveRight < 0 && (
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

        {/* Up Arrow - show when moveUp is positive (need to move UP) */}
        {shouldShowArrow(instructions.moveUp) && instructions.moveUp > 0 && (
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

        {/* Down Arrow - show when moveUp is negative (need to move DOWN) */}
        {shouldShowArrow(instructions.moveUp) && instructions.moveUp < 0 && (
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

        {/* Depth Indicator - Move Closer (positive) shows shrink/inward icon */}
        {shouldShowArrow(instructions.moveCloser) && instructions.moveCloser > 0 && (
          <motion.div
            className="modern-arrow-container depth-closer"
            animate={{
              scale: [1, 0.85, 1],
              opacity: [0.7, 1, 0.7]
            }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow depth-glow"></div>
              <Minimize2 size={28} strokeWidth={2.5} />
            </div>
            <div className="arrow-value">{Math.abs(instructions.moveCloser).toFixed(1)} mm</div>
          </motion.div>
        )}

        {/* Depth Indicator - Move Farther (negative) shows expand/outward icon */}
        {shouldShowArrow(instructions.moveCloser) && instructions.moveCloser < 0 && (
          <motion.div
            className="modern-arrow-container depth-farther"
            animate={{
              scale: [1, 1.15, 1],
              opacity: [0.7, 1, 0.7]
            }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          >
            <div className="modern-arrow">
              <div className="arrow-glow depth-glow"></div>
              <Maximize2 size={28} strokeWidth={2.5} />
            </div>
            <div className="arrow-value">{Math.abs(instructions.moveCloser).toFixed(1)} mm</div>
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
