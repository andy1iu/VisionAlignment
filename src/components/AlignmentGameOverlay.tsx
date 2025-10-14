import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  RotateCw,
  Trophy,
  Star,
  Zap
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

interface Achievement {
  id: string
  title: string
  icon: typeof Trophy
  threshold: number
  unlocked: boolean
}

const AlignmentGameOverlay: React.FC<AlignmentGameOverlayProps> = ({
  instructions,
  percentMatch,
  isActive
}) => {
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(1)
  const [lastMatch, setLastMatch] = useState(0)
  const [showParticles, setShowParticles] = useState(false)
  const [achievements, setAchievements] = useState<Achievement[]>([
    { id: 'good', title: 'Good Alignment', icon: Star, threshold: 70, unlocked: false },
    { id: 'great', title: 'Great Alignment', icon: Trophy, threshold: 90, unlocked: false },
    { id: 'perfect', title: 'Perfect Alignment', icon: Zap, threshold: 99, unlocked: false }
  ])
  const [newAchievement, setNewAchievement] = useState<Achievement | null>(null)

  // Calculate points when alignment improves
  useEffect(() => {
    if (percentMatch > lastMatch && percentMatch > 0) {
      const improvement = percentMatch - lastMatch
      const points = Math.round(improvement * 10 * combo)
      setScore(prev => prev + points)

      // Increase combo if significant improvement
      if (improvement > 2) {
        setCombo(prev => Math.min(prev + 1, 5))
        setShowParticles(true)
        setTimeout(() => setShowParticles(false), 1000)
      }
    } else if (percentMatch < lastMatch && percentMatch > 0) {
      // Reset combo on decline
      setCombo(1)
    }

    setLastMatch(percentMatch)
  }, [percentMatch])

  // Check for achievements
  useEffect(() => {
    setAchievements(prev => {
      const updated = prev.map(achievement => {
        if (!achievement.unlocked && percentMatch >= achievement.threshold) {
          setNewAchievement(achievement)
          setTimeout(() => setNewAchievement(null), 3000)
          return { ...achievement, unlocked: true }
        }
        return achievement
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
      {/* Score Display */}
      <motion.div
        className="score-display"
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 100 }}
      >
        <div className="score-value">
          <Trophy size={20} />
          <span>{score.toFixed(0)} pts</span>
        </div>
        {combo > 1 && (
          <motion.div
            className="combo-indicator"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200 }}
          >
            <Zap size={16} />
            <span>{combo}x</span>
          </motion.div>
        )}
      </motion.div>

      {/* Progress Ring */}
      <div className="progress-ring-container">
        <svg className="progress-ring" width="120" height="120">
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            stroke="rgba(255, 255, 255, 0.2)"
            strokeWidth="4"
          />
          <motion.circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            stroke={getStatusColor()}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 54}`}
            initial={{ strokeDashoffset: 2 * Math.PI * 54 }}
            animate={{
              strokeDashoffset: 2 * Math.PI * 54 * (1 - percentMatch / 100)
            }}
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          />
          <text
            x="60"
            y="65"
            textAnchor="middle"
            fill="white"
            fontSize="24"
            fontWeight="bold"
          >
            {Math.round(percentMatch)}%
          </text>
        </svg>
      </div>

      {/* Directional Arrows */}
      <div className="directional-arrows">
        {/* Horizontal Movement */}
        {shouldShowArrow(instructions.moveRight) && (
          <motion.div
            className={`arrow-indicator horizontal ${getArrowSize(instructions.moveRight)}`}
            style={{
              left: instructions.moveRight > 0 ? 'auto' : '10%',
              right: instructions.moveRight > 0 ? '10%' : 'auto',
              top: '50%',
              transform: 'translateY(-50%)'
            }}
            initial={{ opacity: 0, x: instructions.moveRight > 0 ? -20 : 20 }}
            animate={{
              opacity: [0.6, 1, 0.6],
              x: instructions.moveRight > 0 ? [0, 20, 0] : [0, -20, 0]
            }}
            transition={{
              repeat: Infinity,
              duration: 1.5,
              ease: 'easeInOut'
            }}
          >
            {instructions.moveRight > 0 ? (
              <ArrowRight size={getArrowSize(instructions.moveRight) === 'large' ? 64 : 48} />
            ) : (
              <ArrowLeft size={getArrowSize(instructions.moveRight) === 'large' ? 64 : 48} />
            )}
            <span className="arrow-label">
              {Math.abs(instructions.moveRight).toFixed(1)} mm
            </span>
          </motion.div>
        )}

        {/* Vertical Movement */}
        {shouldShowArrow(instructions.moveUp) && (
          <motion.div
            className={`arrow-indicator vertical ${getArrowSize(instructions.moveUp)}`}
            style={{
              top: instructions.moveUp > 0 ? '10%' : 'auto',
              bottom: instructions.moveUp > 0 ? 'auto' : '10%',
              left: '50%',
              transform: 'translateX(-50%)'
            }}
            initial={{ opacity: 0, y: instructions.moveUp > 0 ? 20 : -20 }}
            animate={{
              opacity: [0.6, 1, 0.6],
              y: instructions.moveUp > 0 ? [0, -20, 0] : [0, 20, 0]
            }}
            transition={{
              repeat: Infinity,
              duration: 1.5,
              ease: 'easeInOut'
            }}
          >
            {instructions.moveUp > 0 ? (
              <ArrowUp size={getArrowSize(instructions.moveUp) === 'large' ? 64 : 48} />
            ) : (
              <ArrowDown size={getArrowSize(instructions.moveUp) === 'large' ? 64 : 48} />
            )}
            <span className="arrow-label">
              {Math.abs(instructions.moveUp).toFixed(1)} mm
            </span>
          </motion.div>
        )}

        {/* Rotation Indicator */}
        {shouldShowArrow(instructions.rotateCCW) && (
          <motion.div
            className={`arrow-indicator rotation ${getArrowSize(instructions.rotateCCW)}`}
            style={{
              top: '10%',
              left: '10%'
            }}
            animate={{
              opacity: [0.6, 1, 0.6],
              rotate: [0, instructions.rotateCCW > 0 ? -15 : 15, 0]
            }}
            transition={{
              repeat: Infinity,
              duration: 2,
              ease: 'easeInOut'
            }}
          >
            {instructions.rotateCCW > 0 ? (
              <RotateCcw size={getArrowSize(instructions.rotateCCW) === 'large' ? 56 : 40} />
            ) : (
              <RotateCw size={getArrowSize(instructions.rotateCCW) === 'large' ? 56 : 40} />
            )}
            <span className="arrow-label">
              {Math.abs(instructions.rotateCCW).toFixed(1)}°
            </span>
          </motion.div>
        )}

        {/* Depth/Closer Indicator */}
        {shouldShowArrow(instructions.moveCloser) && (
          <motion.div
            className={`arrow-indicator depth ${getArrowSize(instructions.moveCloser)}`}
            style={{
              bottom: '10%',
              right: '10%'
            }}
            animate={{
              opacity: [0.6, 1, 0.6],
              scale: instructions.moveCloser > 0 ? [1, 1.2, 1] : [1, 0.8, 1]
            }}
            transition={{
              repeat: Infinity,
              duration: 1.5,
              ease: 'easeInOut'
            }}
          >
            <div className="depth-rings">
              <div className="ring" />
              <div className="ring" />
              <div className="ring" />
            </div>
            <span className="arrow-label">
              {instructions.moveCloser > 0 ? 'Closer' : 'Farther'} {Math.abs(instructions.moveCloser).toFixed(1)} mm
            </span>
          </motion.div>
        )}
      </div>

      {/* Achievement Notification */}
      <AnimatePresence>
        {newAchievement && (
          <motion.div
            className="achievement-popup"
            initial={{ y: -100, opacity: 0, scale: 0.5 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -100, opacity: 0, scale: 0.5 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
          >
            <div className="achievement-content">
              <newAchievement.icon size={32} />
              <div className="achievement-text">
                <div className="achievement-title">Achievement Unlocked!</div>
                <div className="achievement-name">{newAchievement.title}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Particle Effects */}
      {showParticles && (
        <div className="particle-container">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="particle"
              initial={{
                x: '50%',
                y: '50%',
                opacity: 1,
                scale: 1
              }}
              animate={{
                x: `${50 + (Math.random() - 0.5) * 100}%`,
                y: `${50 + (Math.random() - 0.5) * 100}%`,
                opacity: 0,
                scale: 0
              }}
              transition={{
                duration: 1,
                ease: 'easeOut',
                delay: i * 0.02
              }}
            />
          ))}
        </div>
      )}

      {/* Achievement Badges Display */}
      <div className="achievements-bar">
        {achievements.map(achievement => (
          <motion.div
            key={achievement.id}
            className={`achievement-badge ${achievement.unlocked ? 'unlocked' : 'locked'}`}
            whileHover={{ scale: 1.1 }}
            title={`${achievement.title} (${achievement.threshold}%)`}
          >
            <achievement.icon size={20} />
          </motion.div>
        ))}
      </div>

      {/* Perfect Alignment Celebration */}
      {percentMatch >= 99 && (
        <motion.div
          className="perfect-celebration"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          <motion.div
            className="celebration-text"
            animate={{
              scale: [1, 1.2, 1],
              rotate: [0, 5, -5, 0]
            }}
            transition={{
              repeat: Infinity,
              duration: 2
            }}
          >
            PERFECT ALIGNMENT!
          </motion.div>
        </motion.div>
      )}
    </div>
  )
}

export default AlignmentGameOverlay
