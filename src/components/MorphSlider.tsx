import React from 'react'
import { motion } from 'framer-motion'
import { Play, Pause, RotateCcw } from 'lucide-react'
import './MorphSlider.css'

interface MorphSliderProps {
  value: number
  onChange: (value: number) => void
}

const MorphSlider: React.FC<MorphSliderProps> = ({ value, onChange }) => {
  const [isPlaying, setIsPlaying] = React.useState(false)

  React.useEffect(() => {
    let interval: NodeJS.Timeout
    if (isPlaying) {
      interval = setInterval(() => {
        onChange(prev => (prev + 1) % 101)
      }, 50)
    }
    return () => clearInterval(interval)
  }, [isPlaying, onChange])

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(parseInt(e.target.value))
  }

  const handleReset = () => {
    onChange(0)
    setIsPlaying(false)
  }

  const togglePlay = () => {
    setIsPlaying(!isPlaying)
  }

  return (
    <div className="morph-slider">
      <div className="slider-header">
        <div className="slider-title">
          <RotateCcw size={18} />
          <span>Preview Morph</span>
        </div>
        <div className="slider-controls">
          <button 
            className="control-button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button 
            className="control-button"
            onClick={handleReset}
            aria-label="Reset to current view"
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      <div className="slider-container">
        <div className="slider-labels">
          <span className="slider-label">Current View</span>
          <span className="slider-label">Corrected View</span>
        </div>
        
        <div className="slider-track">
          <input
            type="range"
            min="0"
            max="100"
            value={value}
            onChange={handleSliderChange}
            className="slider-input"
            aria-label="Morph between current and corrected view"
          />
          
          <div className="slider-progress" style={{ width: `${value}%` }} />
          
          <div className="slider-thumb" style={{ left: `${value}%` }}>
            <div className="thumb-value">{value}%</div>
          </div>
        </div>
      </div>

      <div className="slider-description">
        <div className="description-text">
          Drag the slider to see gradual transformation from current misaligned view to fully corrected preview
        </div>
      </div>
    </div>
  )
}

export default MorphSlider
