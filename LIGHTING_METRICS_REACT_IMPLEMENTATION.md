# Lighting Metrics - React Implementation

## Overview
Added Lighting metrics section to the Camera Node in the main React application (running on `npm run dev` at port 3000). The section displays real-time camera lighting quality including Brightness, Contrast, Focus, and Sharpness.

## Changes Made

### 1. Backend Algorithm (`backend/alignment_algorithm.py`)
Enhanced image quality calculations to include:

#### Focus Metric
- Uses Laplacian variance for edge detection
- Higher value = better focus
- Formula: `cv2.Laplacian(gray_image, cv2.CV_64F).var()`

#### Sharpness Metric  
- Uses Sobel gradient magnitude (Tenengrad method)
- Measures edge clarity and definition
- Higher gradient = sharper image

### 2. TypeScript Interface (`src/services/calibrationService.ts`)
Updated `RegionAlignmentResult` interface to include:

```typescript
lighting_offset: {
  region_status?: 'INSIDE' | 'OUTSIDE'
  brightness?: number
  contrast?: number
  clipping?: number
  saturation?: number
  focus?: number              // NEW
  sharpness?: number          // NEW
  brightness_current?: number // NEW
  contrast_current?: number   // NEW
  focus_current?: number      // NEW
  sharpness_current?: number  // NEW
}
```

### 3. React Component (`src/components/CameraPanel.tsx`)

#### Added Import
```typescript
import { Sun } from 'lucide-react'
```

#### Added Helper Function
```typescript
const formatLightingMetric = useCallback((
  percentChange: number | undefined, 
  currentValue: number | undefined, 
  thresholdGood: number, 
  thresholdWarning: number
) => {
  // Returns: { value, color, arrow }
  // Color-codes based on deviation from master
  // Green: < threshold, Yellow: mid-range, Red: > warning
}, [])
```

#### Color Coding Thresholds
- **Brightness/Contrast:**
  - 🟢 Green: < 5% change
  - 🟡 Yellow: 5-15% change  
  - 🔴 Red: > 15% change

- **Focus/Sharpness:**
  - 🟢 Green: < 10% change
  - 🟡 Yellow: 10-25% change
  - 🔴 Red: > 25% change

#### Added Data Extraction
```typescript
const lightingOffset = regionAlignmentData?.lighting_offset
const brightnessMetric = formatLightingMetric(lightingOffset?.brightness, lightingOffset?.brightness_current, 5, 15)
const contrastMetric = formatLightingMetric(lightingOffset?.contrast, lightingOffset?.contrast_current, 5, 15)
const focusMetric = formatLightingMetric(lightingOffset?.focus, lightingOffset?.focus_current, 10, 25)
const sharpnessMetric = formatLightingMetric(lightingOffset?.sharpness, lightingOffset?.sharpness_current, 10, 25)
```

#### Added UI Section
Lighting section appears below "Move Closer" instruction with:
- Visual separator (border-top)
- 4 instruction cards with Sun icon (yellow/gold color: `#f9ab00`)
- Blue labels matching UI theme (`#1a73e8`)
- Color-coded values based on thresholds
- Directional arrows (↑↓•)

## Display Format

Each lighting metric shows:
```
Brightness: 128.5 (+2.3%) ↑
           ^^^^^  ^^^^^^  ^
           value  change  arrow
```

- **Value**: Current reading
- **Change**: Percentage change from master template
- **Arrow**: Direction of change (↑ increase, ↓ decrease, • no change)
- **Color**: Status indicator (green/yellow/red)

## UI Layout

The Camera Panel now displays in this order:

1. **Alignment Match** - Overall percent match with region status
2. **Movement Instructions:**
   - Move Right
   - Move Up
   - Rotate CCW
   - Move Closer
3. **--- Separator ---**
4. **Lighting Metrics:**
   - Brightness
   - Contrast
   - Focus
   - Sharpness

## Integration

The lighting data flows through:
1. `alignmentService` calls `/api/detect_alignment`
2. Backend returns `lighting_offset` with all metrics
3. `CameraPanel` receives data via `regionAlignmentData`
4. Component extracts and formats metrics
5. UI displays color-coded values

## Conditional Rendering

Lighting section only appears when:
- `lightingOffset` data is available
- Using region calibration mode
- Calibration has been completed

## User Benefits

1. **Real-time Monitoring** - Instant feedback on lighting conditions
2. **Proactive Alerts** - Color-coded warnings before issues affect alignment
3. **Focus Verification** - Ensure camera is properly focused
4. **Consistency** - Maintain lighting similar to master template
5. **Troubleshooting** - Identify camera/lens issues quickly

## Technical Details

### Metrics Explained

**Brightness (0-255)**
- Average pixel intensity
- Indicates overall lightness/darkness
- Changes suggest lighting conditions shifted

**Contrast (std dev)**
- Standard deviation of pixels
- Measures dynamic range
- Low contrast = flat/washed out image

**Focus (Laplacian variance)**
- Edge sharpness measure
- High value = good focus
- Low value = out of focus, needs adjustment

**Sharpness (gradient magnitude)**
- Edge definition and clarity
- High value = crisp edges
- Low value = motion blur, dirty lens, or poor quality

### When to Act

| Metric | Status | Action Needed |
|--------|--------|---------------|
| 🟢 Green | Good | None - conditions are similar to master |
| 🟡 Yellow | Warning | Monitor - slight deviation detected |
| 🔴 Red | Critical | Take action - significant deviation |

**Critical Actions:**
- **Brightness/Contrast Red**: Adjust lighting or camera exposure
- **Focus Red**: Refocus camera lens
- **Sharpness Red**: Check for motion blur, clean lens, or stabilize camera

## Testing

To see the feature in action:
1. Start backend: `python backend/camera_server.py`
2. Start frontend: `npm run dev` (should be running at http://localhost:3000)
3. Navigate to a camera view
4. Enable region calibration mode
5. Complete calibration with 4 points
6. Lighting section will appear below Movement Instructions

## Future Enhancements

Potential improvements:
- Add sparkline charts showing metric trends over time
- Historical comparison (last 5 minutes average)
- Auto-alert system when thresholds exceeded
- Recommendations for specific actions to take
- Integration with camera auto-adjust features

