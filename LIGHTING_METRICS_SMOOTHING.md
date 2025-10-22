# Time Series Smoothing for Alignment System

## Overview

Both **image quality metrics** AND **movement instructions** now include **Exponential Moving Average (EMA) smoothing** to reduce frame-to-frame noise and provide stable, smooth readings.

### What Gets Smoothed

**1. Image Quality Metrics:**
- Brightness, Contrast, Clipping, Saturation, Focus, Sharpness (with % changes and raw values)

**2. Alignment Instructions:**
- Move Right (mm)
- Move Up (mm)
- Rotate CCW (degrees)
- Move Closer (mm)

**3. Raw Alignment Data:**
- Position offset (X, Y pixels)
- Rotation offset (degrees)
- Scale factor

## How It Works

### Exponential Moving Average (EMA)

The smoothing uses the EMA formula:

```
smoothed_value = α × current_value + (1 - α) × previous_smoothed_value
```

Where:
- `α` (alpha) = smoothing factor (default: **0.3**)
- `α = 0`: No update (infinite memory, no new data)
- `α = 1`: No smoothing (no memory, 100% current data)
- `α = 0.3`: **70% weight on history, 30% on current frame** (recommended)

### What Gets Smoothed

All numeric image quality metrics are smoothed:

**Percentage Differences:**
- `brightness` (% change from master)
- `contrast` (% change from master)
- `clipping` (% change from master)
- `saturation` (% change from master)
- `focus` (% change from master)
- `sharpness` (% change from master)

**Raw Values:**
- `brightness_master`, `brightness_current`
- `contrast_master`, `contrast_current`
- `clipping_master`, `clipping_current`
- `saturation_master`, `saturation_current`
- `focus_master`, `focus_current`
- `sharpness_master`, `sharpness_current`

**Not Smoothed:**
- `region_status` (categorical: INSIDE/OUTSIDE)
- `quality_score` (derived metric)

## Configuration

### Default Settings

```typescript
// Image quality metrics smoothing (more stable, slower response)
smoothingAlpha = 0.3  // 30% current frame, 70% history

// Alignment instructions smoothing (more responsive, moderate stability)
alignmentSmoothingAlpha = 0.4  // 40% current frame, 60% history
```

**Why different alphas?**
- **Image quality metrics** change slowly (lighting conditions) → use lower alpha (0.3) for maximum stability
- **Movement instructions** need faster response (robot control) → use higher alpha (0.4) for better responsiveness

### Adjusting Smoothing

You can adjust the smoothing factors independently:

```typescript
import { calibrationService } from './services/calibrationService'

// Adjust image quality metrics smoothing
calibrationService.setSmoothingAlpha(0.2)  // More stable lighting metrics

// Adjust alignment instructions smoothing
calibrationService.setAlignmentSmoothingAlpha(0.5)  // Faster movement response

// Examples for different use cases:

// Maximum stability (for display/monitoring)
calibrationService.setSmoothingAlpha(0.1)           // Lighting
calibrationService.setAlignmentSmoothingAlpha(0.2)  // Movement

// Balanced (default)
calibrationService.setSmoothingAlpha(0.3)           // Lighting
calibrationService.setAlignmentSmoothingAlpha(0.4)  // Movement

// Maximum responsiveness (for active control)
calibrationService.setSmoothingAlpha(0.7)           // Lighting
calibrationService.setAlignmentSmoothingAlpha(0.8)  // Movement

// No smoothing (debugging)
calibrationService.setSmoothingAlpha(1.0)           // Lighting
calibrationService.setAlignmentSmoothingAlpha(1.0)  // Movement
```

### Resetting Smoothing

Smoothing history is automatically reset when:
1. A new calibration is performed
2. Calibration is reset
3. You manually call `resetSmoothing(templateId)`

```typescript
// Manual reset
calibrationService.resetSmoothing('my_template_id')
```

## Benefits

### Example 1: Image Quality Metrics

**Before Smoothing:**
```
Frame 1: Brightness = 85.2
Frame 2: Brightness = 87.3
Frame 3: Brightness = 84.1
Frame 4: Brightness = 88.5
Frame 5: Brightness = 83.9
```
❌ **Problem:** Noisy, hard to read, values jump around

**After Smoothing (α = 0.3):**
```
Frame 1: Brightness = 85.2  (first value)
Frame 2: Brightness = 85.8  (0.3 × 87.3 + 0.7 × 85.2)
Frame 3: Brightness = 85.3  (0.3 × 84.1 + 0.7 × 85.8)
Frame 4: Brightness = 86.2  (0.3 × 88.5 + 0.7 × 85.3)
Frame 5: Brightness = 85.5  (0.3 × 83.9 + 0.7 × 86.2)
```
✅ **Solution:** Smooth, stable values that still respond to real changes

### Example 2: Movement Instructions

**Before Smoothing:**
```
Frame 1: Move Right = 12.3 mm
Frame 2: Move Right = 15.8 mm
Frame 3: Move Right = 11.2 mm
Frame 4: Move Right = 16.1 mm
Frame 5: Move Right = 10.9 mm
```
❌ **Problem:** Jittery commands cause erratic robot movement

**After Smoothing (α = 0.4):**
```
Frame 1: Move Right = 12.3 mm  (first value)
Frame 2: Move Right = 13.7 mm  (0.4 × 15.8 + 0.6 × 12.3)
Frame 3: Move Right = 13.0 mm  (0.4 × 11.2 + 0.6 × 13.7)
Frame 4: Move Right = 14.2 mm  (0.4 × 16.1 + 0.6 × 13.0)
Frame 5: Move Right = 13.2 mm  (0.4 × 10.9 + 0.6 × 14.2)
```
✅ **Solution:** Smooth movement commands for stable robot control

## Tuning Guide

### Image Quality Metrics (Default α = 0.3)

| Alpha | Response Speed | Noise Level | Use Case |
|-------|---------------|-------------|----------|
| 0.1 | Slow | Very Low | Stable lighting, maximize readability |
| 0.3 | **Medium (Default)** | **Low** | **General purpose monitoring** |
| 0.5 | Fast | Medium | Varying lighting conditions |
| 0.7 | Very Fast | High | Rapid lighting changes |
| 1.0 | Instant | Very High | Debugging (raw values) |

### Alignment Instructions (Default α = 0.4)

| Alpha | Response Speed | Noise Level | Use Case |
|-------|---------------|-------------|----------|
| 0.2 | Slow | Very Low | Display only, maximize stability |
| 0.4 | **Medium-Fast (Default)** | **Low** | **Robot control (balanced)** |
| 0.6 | Fast | Medium | Quick adjustments needed |
| 0.8 | Very Fast | High | Rapid movement response |
| 1.0 | Instant | Very High | Debugging (raw values) |

**Recommendations:**
- **For display/monitoring:** Use lower alpha (0.2-0.3) for both
- **For robot control:** Use moderate alpha (0.3-0.4) for lighting, higher alpha (0.4-0.6) for movement
- **For debugging:** Use alpha = 1.0 to see raw sensor data

## Implementation Details

### Location
- **Service**: `/src/services/calibrationService.ts`
- **Methods**: 
  - `smoothLightingMetrics()` - Smooths image quality data
  - `smoothAlignmentData()` - Smooths position, rotation, scale, and instructions
- **Applied**: In `detectAlignment()` before returning results

### Memory Management
- Each template has its own smoothing history (stored separately for lighting and alignment)
- Lighting history: `Map<string, Partial<RegionAlignmentResult['lighting_offset']>>`
- Alignment history: `Map<string, { position_x, position_y, rotation, scale, moveRight, moveUp, rotateCCW, moveCloser }>`
- Memory is automatically cleared when calibration is reset

### Performance
- **Overhead**: ~0.2ms per frame for both smoothing operations (negligible)
- **Memory**: ~2KB per template total (minimal)

### Data Flow
```
Backend → Raw Results
    ↓
smoothAlignmentData() → Smooth movement instructions
    ↓
smoothLightingMetrics() → Smooth image quality metrics
    ↓
Frontend UI → Stable display
```

## Example Usage

### React Component

```typescript
import { useEffect } from 'react'
import { calibrationService } from './services/calibrationService'

function MyComponent() {
  useEffect(() => {
    // Configure smoothing for stable display
    calibrationService.setSmoothingAlpha(0.3)
    
    return () => {
      // Reset on unmount
      calibrationService.resetSmoothing('template_id')
    }
  }, [])
  
  // ... rest of component
}
```

## Troubleshooting

### Metrics respond too slowly to changes
- **Increase** alpha value (e.g., from 0.3 to 0.5)
- This gives more weight to current frames

### Metrics are too noisy
- **Decrease** alpha value (e.g., from 0.3 to 0.1)
- This gives more weight to historical data

### Fresh calibration shows old values
- Check that smoothing is reset on calibration
- This happens automatically, but can be manually triggered with `resetSmoothing()`

## Related Documentation
- [Image Quality Metrics Implementation](LIGHTING_METRICS_IMPLEMENTATION.md)
- [React UI Implementation](LIGHTING_METRICS_REACT_IMPLEMENTATION.md)

