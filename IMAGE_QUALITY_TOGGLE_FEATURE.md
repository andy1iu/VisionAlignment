# Image Quality Metrics Toggle Switch Feature

## Overview

Added an iOS-style toggle switch to the Image Quality Metrics section that allows users to switch between two display modes:
1. **Percent Misalignment Mode** - Shows the percentage deviation from the master template
2. **Absolute Deviation Mode** - Shows the raw difference from the master template with proper units

## Features

### Toggle Switch
- Located in the header of the "Image Quality Metrics" section
- Positioned to the right of the section title
- iOS-style toggle switch with smooth animation
- Left side labeled with `% %` (Percent icon + symbol) - active when in percent mode
- Right side labeled with `# Δ` (Hash icon + delta symbol) - active when in absolute mode
- Active side displays in bright blue (#6A7FDB), inactive in gray (#666)
- Switch background changes color based on mode
- Smooth sliding animation when toggling
- Styled with theme colors matching the UI

### Display Modes

#### 1. Percent Misalignment Mode (Default)
Shows percentage change from master template:
```
Brightness: +2.3%
Contrast: -5.1%
Focus: +12.5%
```

**Format:** `[+/-]XX.X%`
- Green: < 5% deviation (brightness/contrast) or < 10% (focus/sharpness)
- Yellow: < 15% deviation (brightness/contrast) or < 25% (focus/sharpness)
- Red: >= 15% or 25% deviation

#### 2. Absolute Deviation Mode
Shows raw difference from master template with units:
```
Brightness: +5.80 px
Contrast: -12.34 px
Saturation: +0.45 bits
Clipping: +0.02 ratio
Focus: +125.50
Sharpness: -8.75
```

**Format:** `[+/-]XX.XX[unit]`
- Uses the same color coding based on the underlying percentage deviation
- Includes proper units for each metric

### Metrics Displayed

All 6 image quality metrics support both display modes:

| Metric | Unit (Absolute Mode) | Description |
|--------|---------------------|-------------|
| **Brightness** | px | Average pixel intensity (0-255 range) |
| **Contrast** | px | Standard deviation of pixel values |
| **Clipping** | ratio | Ratio of over/under-exposed pixels (0-1 range) |
| **Saturation** | bits | Histogram entropy (information content) |
| **Focus** | (unitless) | Laplacian variance (edge sharpness) |
| **Sharpness** | (unitless) | Mean gradient magnitude |

### How It Works

#### State Management
```typescript
const [metricDisplayMode, setMetricDisplayMode] = useState<'percent' | 'absolute'>('percent')
```

#### Format Function Enhancement
The `formatLightingMetric` function now returns both display formats:
```typescript
{
  percentDisplay: "+2.3%",      // Percentage change
  absoluteDisplay: "+5.80",     // Raw difference with unit
  masterDisplay: "128.50",      // Master value with unit
  currentDisplay: "134.30",     // Current value with unit
  color: "#137333",             // Color based on deviation
  arrow: "↑"                    // Direction indicator
}
```

#### Conditional Rendering
```tsx
{metricDisplayMode === 'percent' 
  ? brightnessMetric.percentDisplay 
  : brightnessMetric.absoluteDisplay}
```

## Implementation Details

### Code Changes

#### 1. Imports (`CameraPanel.tsx`)
Added icons for toggle button:
```typescript
import { Percent, Hash } from 'lucide-react'
```

#### 2. State Addition
```typescript
const [metricDisplayMode, setMetricDisplayMode] = useState<'percent' | 'absolute'>('percent')
```

#### 3. Enhanced Format Function
```typescript
const formatLightingMetric = useCallback((
  percentChange: number | undefined,
  currentValue: number | undefined,
  masterValue: number | undefined,
  thresholdGood: number,
  thresholdWarning: number,
  unit: string = ''  // NEW: Unit parameter
) => {
  // ... existing logic
  
  // NEW: Calculate absolute deviation
  const absoluteDeviation = masterValue !== undefined ? currentValue - masterValue : 0
  const absoluteDisplay = absoluteDeviation >= 0 
    ? `+${absoluteDeviation.toFixed(2)}${unit}` 
    : `${absoluteDeviation.toFixed(2)}${unit}`

  return {
    percentDisplay: `${percentChange > 0 ? '+' : ''}${percentChange.toFixed(1)}%`,
    absoluteDisplay,  // NEW
    masterDisplay: masterValue !== undefined ? `${masterValue.toFixed(2)}${unit}` : 'N/A',
    currentDisplay: `${currentValue.toFixed(2)}${unit}`,
    color,
    arrow
  }
}, [])
```

#### 4. Metric Calls with Units
```typescript
const brightnessMetric = formatLightingMetric(
  lightingOffset?.brightness,
  lightingOffset?.brightness_current,
  lightingOffset?.brightness_master,
  5,
  15,
  ' px' // Brightness is 0-255 (pixel intensity)
)

const contrastMetric = formatLightingMetric(
  lightingOffset?.contrast,
  lightingOffset?.contrast_current,
  lightingOffset?.contrast_master,
  5,
  15,
  ' px' // Contrast is std dev (pixel units)
)

const clippingMetric = formatLightingMetric(
  lightingOffset?.clipping,
  lightingOffset?.clipping_current,
  lightingOffset?.clipping_master,
  2,
  5,
  ' ratio' // Clipping is ratio (0-1)
)

const saturationMetric = formatLightingMetric(
  lightingOffset?.saturation,
  lightingOffset?.saturation_current,
  lightingOffset?.saturation_master,
  5,
  15,
  ' bits' // Saturation is entropy (bits)
)

const focusMetric = formatLightingMetric(
  lightingOffset?.focus,
  lightingOffset?.focus_current,
  lightingOffset?.focus_master,
  10,
  25,
  '' // Focus is Laplacian variance (unitless)
)

const sharpnessMetric = formatLightingMetric(
  lightingOffset?.sharpness,
  lightingOffset?.sharpness_current,
  lightingOffset?.sharpness_master,
  10,
  25,
  '' // Sharpness is gradient magnitude (unitless)
)
```

#### 5. Toggle Switch UI
```tsx
{/* Toggle Switch */}
<div style={{
  display: 'flex',
  alignItems: 'center',
  gap: '8px'
}}>
  {/* Left label - Percent mode */}
  <span style={{
    fontSize: '9px',
    color: metricDisplayMode === 'percent' ? '#6A7FDB' : '#666',
    fontWeight: metricDisplayMode === 'percent' ? 700 : 500,
    transition: 'all 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    gap: '3px'
  }}>
    <Percent size={10} />
    %
  </span>
  
  {/* Toggle switch */}
  <div
    onClick={() => setMetricDisplayMode(prev => prev === 'percent' ? 'absolute' : 'percent')}
    style={{
      position: 'relative',
      width: '36px',
      height: '18px',
      backgroundColor: metricDisplayMode === 'absolute' ? '#6A7FDB' : 'rgba(106, 127, 219, 0.3)',
      borderRadius: '9px',
      cursor: 'pointer',
      transition: 'background-color 0.3s ease',
      border: '1px solid rgba(106, 127, 219, 0.5)'
    }}
  >
    {/* Switch knob */}
    <div style={{
      position: 'absolute',
      top: '2px',
      left: metricDisplayMode === 'absolute' ? '18px' : '2px',
      width: '12px',
      height: '12px',
      backgroundColor: '#fff',
      borderRadius: '50%',
      transition: 'left 0.3s ease',
      boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
    }} />
  </div>
  
  {/* Right label - Absolute mode */}
  <span style={{
    fontSize: '9px',
    color: metricDisplayMode === 'absolute' ? '#6A7FDB' : '#666',
    fontWeight: metricDisplayMode === 'absolute' ? 700 : 500,
    transition: 'all 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    gap: '3px'
  }}>
    <Hash size={10} />
    Δ
  </span>
</div>
```

#### 6. Updated Metric Display
```tsx
<span style={{
  fontSize: '14px',
  fontWeight: 700,
  color: brightnessMetric.color
}}>
  {metricDisplayMode === 'percent' 
    ? brightnessMetric.percentDisplay 
    : brightnessMetric.absoluteDisplay}
</span>
```

## User Experience

### Workflow
1. User views Image Quality Metrics section
2. Default view shows percentage deviations (+2.3%, -5.1%, etc.)
3. Toggle switch displays on the right with `% %` (left) and `# Δ` (right) labels
4. Switch knob is positioned on the left (percent mode), background is light
5. User clicks the toggle switch to see raw differences
6. Switch knob slides smoothly to the right, background turns bright blue
7. Display switches to absolute values with units (+5.80 px, -12.34 px, +0.45 bits, etc.)
8. Right label `# Δ` becomes active (bright blue), left label `% %` becomes gray
9. Clicking again returns to percentage view with smooth animation
10. Toggle persists during the session (resets on page reload)

### When to Use Each Mode

**Percent Mode (Default):**
- Quick assessment of relative quality changes
- Easy to understand at a glance
- Good for determining if action is needed

**Absolute Mode:**
- Debugging specific quality issues
- Understanding actual magnitude of changes
- Comparing values across different calibrations
- Scientific/technical analysis

## Example Comparisons

### Brightness Example
| Master | Current | Percent Mode | Absolute Mode |
|--------|---------|--------------|---------------|
| 128.50 px | 134.30 px | +4.5% | +5.80 px |
| 200.00 px | 190.00 px | -5.0% | -10.00 px |

### Contrast Example
| Master | Current | Percent Mode | Absolute Mode |
|--------|---------|--------------|---------------|
| 45.20 px | 42.00 px | -7.1% | -3.20 px |
| 38.50 px | 43.25 px | +12.3% | +4.75 px |

### Clipping Example
| Master | Current | Percent Mode | Absolute Mode |
|--------|---------|--------------|---------------|
| 0.05 ratio | 0.08 ratio | +60.0% | +0.03 ratio |
| 0.10 ratio | 0.07 ratio | -30.0% | -0.03 ratio |

### Saturation Example
| Master | Current | Percent Mode | Absolute Mode |
|--------|---------|--------------|---------------|
| 6.50 bits | 6.95 bits | +6.9% | +0.45 bits |
| 7.20 bits | 6.80 bits | -5.6% | -0.40 bits |

## Benefits

1. **Flexibility**: Users can choose the view that makes most sense for their workflow
2. **Context**: Absolute values provide concrete numbers for technical analysis
3. **Quick Assessment**: Percentage view for at-a-glance quality checks
4. **No Information Loss**: Both views show the same underlying data, just formatted differently
5. **Proper Units**: Absolute mode shows actual measurement units (bits, pixel intensity, etc.)
6. **Maintains Compatibility**: Percentage mode preserves the original behavior

## Technical Notes

### Color Coding
- Color is always determined by the percentage deviation, regardless of display mode
- This ensures consistent visual feedback across both modes
- A 10% brightness change appears yellow in both modes

### Precision
- Percentage: 1 decimal place (e.g., `+2.3%`)
- Absolute: 2 decimal places (e.g., `+5.80`)
- Master/Current values: 2 decimal places with units

### State Persistence
- Current implementation: State resets on component unmount
- Future enhancement: Could persist to localStorage for user preference

## Future Enhancements

1. **Remember User Preference**: Store toggle state in localStorage
2. **Additional Modes**: Could add "Normalized" mode showing z-scores
3. **Export Data**: Allow copying metric values in current mode
4. **Threshold Customization**: Let users adjust color thresholds per metric
5. **Historical View**: Show metric trends over time
6. **Multi-Metric View**: Compare multiple templates side-by-side

## Related Files

- `/src/components/CameraPanel.tsx` - Main implementation
- `/backend/alignment_algorithm.py` - Image quality calculation
- `ALGORITHM.md` - Algorithm documentation
- `FUTURE_WORK.md` - Future improvements

## Testing

### Manual Test Cases

1. **Toggle Switch Functionality**
   - [ ] Click switch toggles from Percent to Absolute mode
   - [ ] Click again toggles back to Percent mode
   - [ ] Switch knob slides smoothly between positions
   - [ ] Switch background color changes (light → blue → light)
   - [ ] Left label `% %` is active (blue) in Percent mode
   - [ ] Right label `# Δ` is active (blue) in Absolute mode
   - [ ] Inactive labels appear gray

2. **Display Accuracy**
   - [ ] Percent mode shows `+X.X%` format
   - [ ] Absolute mode shows `+X.XX[unit]` format
   - [ ] Negative values display correctly in both modes
   - [ ] Units appear correctly in Absolute mode:
     - [ ] Brightness shows `px`
     - [ ] Contrast shows `px`
     - [ ] Clipping shows `ratio`
     - [ ] Saturation shows `bits`
     - [ ] Focus shows no unit (unitless)
     - [ ] Sharpness shows no unit (unitless)

3. **Color Coding**
   - [ ] Green for good values (both modes)
   - [ ] Yellow for warning values (both modes)
   - [ ] Red for critical values (both modes)
   - [ ] Color remains consistent when switching modes

4. **All Metrics**
   - [ ] Brightness toggle works with `px` unit
   - [ ] Contrast toggle works with `px` unit
   - [ ] Clipping toggle works with `ratio` unit
   - [ ] Saturation toggle works with `bits` unit
   - [ ] Focus toggle works (unitless)
   - [ ] Sharpness toggle works (unitless)

5. **Animation & UX**
   - [ ] Switch knob transition is smooth (0.3s)
   - [ ] Background color transition is smooth (0.3s)
   - [ ] Label color/weight transitions are smooth (0.2s)
   - [ ] Switch is clickable and responsive

6. **Edge Cases**
   - [ ] N/A values display correctly
   - [ ] Zero deviation displays correctly (`+0.00` or `+0.0%`)
   - [ ] Very large deviations don't break layout
   - [ ] Very small font sizes remain readable

## Known Issues

None currently identified.

---

**Created:** October 22, 2025  
**Last Updated:** October 22, 2025  
**Version:** 1.0

