import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Camera, Play, RotateCcw, ArrowRight, ArrowUp, Move3D, Navigation, Home } from 'lucide-react'
import AlignmentGameOverlay from './AlignmentGameOverlay'
import { useNavigate } from 'react-router-dom'
import './DemoView.css'

interface Instructions {
  moveRight: number
  moveUp: number
  rotateCCW: number
  moveCloser: number
}

const DemoView: React.FC = () => {
  const navigate = useNavigate()
  const [percentMatch, setPercentMatch] = useState(45)
  const [instructions, setInstructions] = useState<Instructions>({
    moveRight: 8.5,
    moveUp: -4.2,
    rotateCCW: 12.3,
    moveCloser: 6.1
  })
  const [isRunning, setIsRunning] = useState(false)
  const [phase, setPhase] = useState(0)

  // Simulation phases - demonstrates gradual alignment improvement
  const simulationPhases = [
    // Phase 0: Starting misaligned
    { match: 45, instructions: { moveRight: 8.5, moveUp: -4.2, rotateCCW: 12.3, moveCloser: 6.1 } },
    // Phase 1: Some improvement
    { match: 55, instructions: { moveRight: 5.2, moveUp: -2.8, rotateCCW: 8.7, moveCloser: 3.9 } },
    // Phase 2: Getting better
    { match: 65, instructions: { moveRight: 3.1, moveUp: -1.5, rotateCCW: 5.2, moveCloser: 2.1 } },
    // Phase 3: Good alignment
    { match: 75, instructions: { moveRight: 1.8, moveUp: -0.9, rotateCCW: 2.8, moveCloser: 1.2 } },
    // Phase 4: Great alignment
    { match: 85, instructions: { moveRight: 0.9, moveUp: -0.4, rotateCCW: 1.1, moveCloser: 0.5 } },
    // Phase 5: Excellent alignment
    { match: 92, instructions: { moveRight: 0.4, moveUp: -0.2, rotateCCW: 0.5, moveCloser: 0.2 } },
    // Phase 6: Near perfect
    { match: 97, instructions: { moveRight: 0.1, moveUp: -0.05, rotateCCW: 0.1, moveCloser: 0.05 } },
    // Phase 7: Perfect!
    { match: 99.5, instructions: { moveRight: 0.02, moveUp: 0.01, rotateCCW: 0.02, moveCloser: 0.01 } }
  ]

  // Run simulation automatically
  useEffect(() => {
    if (!isRunning) return

    const interval = setInterval(() => {
      setPhase(prev => {
        const nextPhase = prev + 1
        if (nextPhase >= simulationPhases.length) {
          // Restart from beginning
          return 0
        }
        return nextPhase
      })
    }, 2500) // Change phase every 2.5 seconds

    return () => clearInterval(interval)
  }, [isRunning])

  // Update values based on current phase
  useEffect(() => {
    const currentPhase = simulationPhases[phase]
    setPercentMatch(currentPhase.match)
    setInstructions(currentPhase.instructions)
  }, [phase])

  const handleStart = () => {
    setIsRunning(true)
    setPhase(0)
  }

  const handleReset = () => {
    setIsRunning(false)
    setPhase(0)
    setPercentMatch(45)
    setInstructions({
      moveRight: 8.5,
      moveUp: -4.2,
      rotateCCW: 12.3,
      moveCloser: 6.1
    })
  }

  const getMatchColor = (percent: number) => {
    if (percent >= 90) return '#137333'
    if (percent >= 70) return '#ea8600'
    return '#d93025'
  }

  const getMatchStatus = (percent: number) => {
    if (percent >= 90) return 'ALIGNED'
    if (percent >= 70) return 'ACCEPTABLE'
    return 'MISALIGNED'
  }

  return (
    <div className="demo-view">
      {/* Header */}
      <div className="demo-header">
        <div className="demo-header-left">
          <button
            className="demo-home-button"
            onClick={() => navigate('/')}
            title="Back to Dashboard"
          >
            <Home size={20} />
            <span>Dashboard</span>
          </button>
          <h1 className="demo-title">Gamified Alignment Demo</h1>
        </div>
        <div className="demo-header-right">
          <div
            className="demo-status-badge"
            style={{ backgroundColor: getMatchColor(percentMatch) }}
          >
            {getMatchStatus(percentMatch)} - {Math.round(percentMatch)}%
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="demo-main">
        <div className="demo-content">
          {/* Video/Camera Feed Area */}
          <div className="demo-camera-panel">
            <div className="demo-camera-header">
              <div className="demo-camera-title">
                <Camera size={20} />
                <span>Simulated Camera Feed</span>
              </div>
              <div className="demo-controls">
                {!isRunning ? (
                  <button
                    className="demo-control-button start"
                    onClick={handleStart}
                  >
                    <Play size={16} />
                    <span>Start Demo</span>
                  </button>
                ) : (
                  <button
                    className="demo-control-button reset"
                    onClick={handleReset}
                  >
                    <RotateCcw size={16} />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            <div className="demo-camera-container">
              {/* Demo Feed Background */}
              <div className="demo-feed">
                {/* Placeholder for camera feed - using a factory scene */}
                <div className="demo-factory-scene">
                  <div className="demo-workbench">
                    <div className="demo-part" style={{
                      transform: `translate(${instructions.moveRight * 3}px, ${-instructions.moveUp * 3}px) rotate(${instructions.rotateCCW}deg)`,
                      transition: 'transform 1s ease-in-out'
                    }}>
                      <div className="part-body"></div>
                      <div className="part-detail"></div>
                      <div className="part-detail"></div>
                    </div>
                    <div className="demo-template-outline">
                      <div className="template-corners">
                        <div className="corner top-left"></div>
                        <div className="corner top-right"></div>
                        <div className="corner bottom-left"></div>
                        <div className="corner bottom-right"></div>
                      </div>
                    </div>
                  </div>

                  {/* Alignment indicators on the scene */}
                  <div className="demo-alignment-indicator" style={{
                    background: `radial-gradient(circle, ${getMatchColor(percentMatch)}40, transparent)`,
                    transition: 'background 0.5s ease'
                  }}></div>
                </div>

                {/* Game Mode Overlay - Always Active for Demo */}
                <AlignmentGameOverlay
                  instructions={instructions}
                  percentMatch={percentMatch}
                  isActive={isRunning}
                />
              </div>
            </div>
          </div>

          {/* Instructions Sidebar */}
          <div className="demo-sidebar">
            <div className="demo-sidebar-header">
              <Navigation size={16} />
              <span>Movement Instructions</span>
            </div>
            <div className="demo-sidebar-content">
              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#1a73e8' }}>
                  <ArrowRight size={20} />
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">Move Right</div>
                  <div className="demo-instruction-val">
                    {instructions.moveRight.toFixed(3)} mm
                  </div>
                </div>
              </div>

              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#1a73e8' }}>
                  <ArrowUp size={20} />
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">Move Up</div>
                  <div className="demo-instruction-val">
                    {instructions.moveUp.toFixed(3)} mm
                  </div>
                </div>
              </div>

              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#ea8600' }}>
                  <RotateCcw size={20} />
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">Rotate CCW</div>
                  <div className="demo-instruction-val">
                    {instructions.rotateCCW.toFixed(3)}°
                  </div>
                </div>
              </div>

              <div className="demo-instruction-card">
                <div className="demo-instruction-icon" style={{ color: '#137333' }}>
                  <Move3D size={20} />
                </div>
                <div className="demo-instruction-info">
                  <div className="demo-instruction-name">Move Closer</div>
                  <div className="demo-instruction-val">
                    {instructions.moveCloser.toFixed(3)} mm
                  </div>
                </div>
              </div>
            </div>

            {/* Demo Info */}
            <div className="demo-info">
              <div className="demo-info-header">Demo Information</div>
              <div className="demo-info-content">
                <p>This demo simulates the gamified alignment system without requiring camera hardware.</p>
                <ul>
                  <li>Animated directional arrows</li>
                  <li>Real-time scoring system</li>
                  <li>Achievement unlocks</li>
                  <li>Combo multipliers</li>
                  <li>Progress tracking</li>
                </ul>
                <p className="demo-info-phase">
                  Phase: {phase + 1} / {simulationPhases.length}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DemoView
