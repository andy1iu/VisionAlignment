# Percent Match: Final Complete Documentation

## Overview

The **percent_match** metric quantifies how well-aligned the current camera view is compared to the calibrated master template. It combines multiple quality components into a single percentage score (0-100%), where:

- **95-100%**: Perfectly aligned (normal calibration perturbations)
- **80-95%**: Well aligned (minor misalignment)
- **70-80%**: Moderately aligned (noticeable misalignment)
- **Below 70%**: Poorly aligned (Status: OUTSIDE)

---

## Complete Mathematical Equation

### Main Formula

```
percent_match = 100 × alignment_quality

alignment_quality = Σ (component_quality × component_weight)
```

### Weighted Components

```
alignment_quality = 
    position_quality    × 0.37  +
    rotation_quality    × 0.37  +
    scale_quality       × 0.10  +
    lighting_quality    × 0.07  +
    feature_quality     × 0.05  +
    boundary_quality    × 0.04
                        ------
    Total weights       = 1.00 (100%)
```

---

## Component Quality Calculations

### 1. Position Quality (Weight: 37%)

Measures translational alignment in pixels.

```python
# Calculate Euclidean distance from calibrated position
position_distance = √(offset_x² + offset_y²)

# Exponential decay with σ = 50 pixels
position_quality = exp(-(position_distance / 50.0)²)
```

**Quality at Different Distances:**
| Distance | Quality |
|----------|---------|
| 0 px     | 100.0%  |
| 11 px    | 95.1%   |
| 25 px    | 77.9%   |
| 50 px    | 60.7%   |
| 75 px    | 35.0%   |
| 100 px   | 18.3%   |

### 2. Rotation Quality (Weight: 37%)

Measures angular alignment in degrees.

```python
# Get absolute rotation offset
rotation_abs = |rotation_deg|

# Exponential decay with σ = 10 degrees
rotation_quality = exp(-(rotation_abs / 10.0)²)
```

**Quality at Different Rotations:**
| Rotation | Quality |
|----------|---------|
| 0°       | 100.0%  |
| 5°       | 95.1%   |
| 7.5°     | 77.9%   |
| 10°      | 60.7%   |
| 15°      | 35.0%   |
| 20°      | 18.3%   |

### 3. Scale Quality (Weight: 10%)

Measures zoom/distance alignment.

```python
# Calculate deviation from perfect scale (1.0)
scale_deviation = |scale_factor - 1.0|

# Exponential decay with σ = 0.06 (6%)
scale_quality = exp(-(scale_deviation / 0.06)²)
```

**Quality at Different Scale Deviations:**
| Scale Factor | Deviation | Quality |
|--------------|-----------|---------|
| 1.00         | 0%        | 100.0%  |
| 1.03         | 3%        | 95.1%   |
| 1.045        | 4.5%      | 77.9%   |
| 1.06         | 6%        | 60.7%   |
| 1.09         | 9%        | 35.0%   |
| 1.12         | 12%       | 18.3%   |

### 4. Lighting Quality (Weight: 7%)

Measures image quality deviation from master.

```python
# Get percentage deviations for each metric
brightness_dev = |lighting_offset.brightness|  # % difference
contrast_dev = |lighting_offset.contrast|      # % difference
saturation_dev = |lighting_offset.saturation|  # % difference

# Average the absolute percentage deviations
avg_lighting_dev = (brightness_dev + contrast_dev + saturation_dev) / 3.0

# Exponential decay with σ = 30%
lighting_quality = exp(-(avg_lighting_dev / 30.0)²)
```

**Quality at Different Lighting Deviations:**
| Avg Deviation | Quality |
|---------------|---------|
| 0%            | 100.0%  |
| 15%           | 95.1%   |
| 22.5%         | 77.9%   |
| 30%           | 60.7%   |
| 45%           | 35.0%   |
| 60%           | 18.3%   |

### 5. Feature Quality (Weight: 5%)

Measures feature point matching success.

```python
# Ratio of matched features (from SIFT/ORB)
feature_quality = num_inliers / total_features
```

**Typical Range:** 0.3 - 1.0 (30% - 100%)

### 6. Boundary Quality (Weight: 4%)

Checks if region is within safe image margins.

```python
# Check if all corners are inside margins (20px from edge)
img_h, img_w = image.shape[:2]
margin = 20

geometrically_inside = (
    all(corner_x >= margin) AND
    all(corner_x < img_w - margin) AND
    all(corner_y >= margin) AND
    all(corner_y < img_h - margin)
)

boundary_quality = 1.0 if geometrically_inside else 0.5
```

---

## Exponential Decay Function

All spatial and lighting metrics use **Gaussian/Exponential Decay** for smooth, unbounded degradation:

```
Quality(deviation) = exp(-(deviation / σ)²)
```

Where `σ` (sigma) is the standard deviation parameter that controls the decay rate.

### Key Properties

1. **Always > 0**: Quality never reaches zero, allowing infinite degradation
2. **Smooth Decay**: No hard caps or sudden jumps
3. **68-95-99.7 Rule**: 
   - 68% of quality retained at 1σ deviation → ~90.5%
   - 95% of quality retained at 0.5σ deviation → ~97.8%
   - At 2σ deviation → ~60.7% quality

### Universal Decay Table

| Deviation | Quality | Description |
|-----------|---------|-------------|
| 0.0σ      | 100.0%  | Perfect alignment |
| 0.22σ     | 95.0%   | Negligible deviation |
| 0.5σ      | 97.8%   | Small perturbation |
| 1.0σ      | 90.5%   | Standard deviation |
| 1.5σ      | 77.9%   | Moderate deviation |
| 2.0σ      | 60.7%   | Large deviation |
| 3.0σ      | 30.1%   | Very large deviation |
| 4.0σ      | 11.1%   | Extreme deviation |

---

## Status Determination

The region status (INSIDE/OUTSIDE) is determined by the percent_match value, not geometric position:

```python
outside_threshold = 70.0

if percent_match >= outside_threshold:
    status = "INSIDE"
else:
    status = "OUTSIDE"
```

This ensures status reflects actual alignment quality.

---

## Time Series Smoothing (Frontend)

To prevent jittery values, **Exponential Moving Average (EMA)** smoothing is applied to:

### Smoothed Metrics

| Metric             | Alpha | History Weight | Description |
|--------------------|-------|----------------|-------------|
| Lighting metrics   | 0.30  | 70%            | Very stable, slow response |
| Percent match      | 0.35  | 65%            | Moderate smoothing |
| Alignment values   | 0.40  | 60%            | More responsive |

### EMA Formula

```
smoothed_value = α × current_value + (1 - α) × previous_smoothed_value
```

Where:
- `α` (alpha) = smoothing factor (0-1)
- Lower α = more smoothing, slower response
- Higher α = less smoothing, faster response

### Smoothing Reset

All smoothing histories are cleared when:
- New calibration is performed
- `resetSmoothing(templateId)` is called

---

## Configuration Parameters

### Backend (`backend/alignment_algorithm.py`)

```python
"alignment_quality": {
    # Sigma values for exponential decay
    "position_sigma_pixels": 50.0,      # Position tolerance
    "rotation_sigma_degrees": 10.0,     # Rotation tolerance
    "scale_sigma": 0.06,                # Scale tolerance (6%)
    "lighting_sigma_percent": 30.0,     # Lighting tolerance
    
    # Component weights (must sum to 1.0)
    "position_weight": 0.37,            # 37%
    "rotation_weight": 0.37,            # 37%
    "scale_weight": 0.10,               # 10%
    "lighting_weight": 0.07,            # 7%
    "feature_weight": 0.05,             # 5%
    "boundary_weight": 0.04,            # 4%
    
    # Thresholds
    "success_threshold": 80.0,          # Minimum for "success"
    "outside_threshold": 70.0,          # Below this = OUTSIDE status
    
    # Mode
    "use_exponential_decay": True       # Use exponential vs linear
}
```

### Frontend (`src/services/calibrationService.ts`)

```typescript
private smoothingAlpha: number = 0.3               // Lighting metrics
private alignmentSmoothingAlpha: number = 0.4      // Movement/alignment
private percentMatchSmoothingAlpha: number = 0.35  // Percent match
```

---

## Expected Behavior Examples

### Example 1: Freshly Calibrated Camera

**Inputs:**
- Position offset: 8 pixels
- Rotation: 2°
- Scale deviation: 1.5%
- Lighting deviation: 8%
- Feature match: 85%
- Boundary: Inside

**Calculation:**
```
position_quality  = exp(-(8/50)²)   = 0.9744 (97.4%)
rotation_quality  = exp(-(2/10)²)   = 0.9802 (98.0%)
scale_quality     = exp(-(0.015/0.06)²) = 0.9692 (96.9%)
lighting_quality  = exp(-(8/30)²)   = 0.9438 (94.4%)
feature_quality   = 0.85            (85.0%)
boundary_quality  = 1.0             (100.0%)

alignment_quality = 
    0.9744 × 0.37 +
    0.9802 × 0.37 +
    0.9692 × 0.10 +
    0.9438 × 0.07 +
    0.85   × 0.05 +
    1.0    × 0.04
    = 0.9704

percent_match = 97.04%
status = INSIDE (≥ 70%)
```

**Result:** ✅ **97.0%** - Excellent alignment

---

### Example 2: Slightly Misaligned

**Inputs:**
- Position offset: 25 pixels
- Rotation: 7°
- Scale deviation: 4%
- Lighting deviation: 18%
- Feature match: 75%
- Boundary: Inside

**Calculation:**
```
position_quality  = exp(-(25/50)²)  = 0.7788 (77.9%)
rotation_quality  = exp(-(7/10)²)   = 0.6126 (61.3%)
scale_quality     = exp(-(0.04/0.06)²) = 0.7066 (70.7%)
lighting_quality  = exp(-(18/30)²)  = 0.7165 (71.7%)
feature_quality   = 0.75            (75.0%)
boundary_quality  = 1.0             (100.0%)

alignment_quality = 
    0.7788 × 0.37 +
    0.6126 × 0.37 +
    0.7066 × 0.10 +
    0.7165 × 0.07 +
    0.75   × 0.05 +
    1.0    × 0.04
    = 0.7055

percent_match = 70.55%
status = INSIDE (≥ 70%)
```

**Result:** ⚠️ **70.6%** - Borderline, needs adjustment

---

### Example 3: Moderately Misaligned

**Inputs:**
- Position offset: 45 pixels
- Rotation: 12°
- Scale deviation: 7%
- Lighting deviation: 25%
- Feature match: 65%
- Boundary: Inside

**Calculation:**
```
position_quality  = exp(-(45/50)²)  = 0.4449 (44.5%)
rotation_quality  = exp(-(12/10)²)  = 0.3012 (30.1%)
scale_quality     = exp(-(0.07/0.06)²) = 0.2982 (29.8%)
lighting_quality  = exp(-(25/30)²)  = 0.4966 (49.7%)
feature_quality   = 0.65            (65.0%)
boundary_quality  = 1.0             (100.0%)

alignment_quality = 
    0.4449 × 0.37 +
    0.3012 × 0.37 +
    0.2982 × 0.10 +
    0.4966 × 0.07 +
    0.65   × 0.05 +
    1.0    × 0.04
    = 0.3975

percent_match = 39.75%
status = OUTSIDE (< 70%)
```

**Result:** ❌ **39.8%** - Poor alignment, status OUTSIDE

---

### Example 4: Severely Misaligned

**Inputs:**
- Position offset: 120 pixels
- Rotation: 25°
- Scale deviation: 15%
- Lighting deviation: 45%
- Feature match: 40%
- Boundary: Outside

**Calculation:**
```
position_quality  = exp(-(120/50)²) = 0.0183 (1.8%)
rotation_quality  = exp(-(25/10)²)  = 0.0111 (1.1%)
scale_quality     = exp(-(0.15/0.06)²) = 0.0111 (1.1%)
lighting_quality  = exp(-(45/30)²)  = 0.1054 (10.5%)
feature_quality   = 0.40            (40.0%)
boundary_quality  = 0.5             (50.0%)

alignment_quality = 
    0.0183 × 0.37 +
    0.0111 × 0.37 +
    0.0111 × 0.10 +
    0.1054 × 0.07 +
    0.40   × 0.05 +
    0.5    × 0.04
    = 0.0556

percent_match = 5.56%
status = OUTSIDE (< 70%)
```

**Result:** ❌ **5.6%** - Severe misalignment

---

## Comparison with Linear Decay (Legacy)

The system also supports linear decay (legacy mode) when `use_exponential_decay = False`:

```python
# Linear decay (legacy)
position_quality = max(0.0, 1.0 - min(1.0, position_distance / max_threshold))

# Exponential decay (current)
position_quality = exp(-(position_distance / sigma)²)
```

### Key Differences

| Aspect              | Linear Decay       | Exponential Decay  |
|---------------------|--------------------|--------------------|
| Quality at perfect  | 100%               | 100%               |
| Degradation         | Constant rate      | Accelerating       |
| Hard cap            | Yes (at max)       | No (asymptotic)    |
| Extreme values      | Capped at 0%       | Approaches 0%      |
| ML suitability      | Limited            | Excellent          |
| Smoothness          | Linear             | Smooth curve       |

**Exponential decay** is preferred for ML applications because it provides smoother, unbounded feedback.

---

## Implementation Details

### Backend Location
File: `backend/alignment_algorithm.py`  
Method: `_region_calibration_alignment()`  
Lines: ~1100-1230

### Frontend Smoothing Location
File: `src/services/calibrationService.ts`  
Method: `smoothAlignmentData()`  
Lines: ~168-234

---

## Tuning Guide

### To Make More Tolerant (Higher Scores)
Increase sigma values:
```python
"position_sigma_pixels": 50.0 → 75.0    # More forgiving on position
"rotation_sigma_degrees": 10.0 → 15.0   # More forgiving on rotation
```

### To Make More Strict (Lower Scores)
Decrease sigma values:
```python
"position_sigma_pixels": 50.0 → 30.0    # Stricter on position
"rotation_sigma_degrees": 10.0 → 7.0    # Stricter on rotation
```

### To Emphasize Different Components
Adjust weights (must sum to 1.0):
```python
"position_weight": 0.39 → 0.45          # Prioritize position
"rotation_weight": 0.39 → 0.45          # Prioritize rotation
"lighting_weight": 0.03 → 0.01          # De-emphasize lighting
```

### To Adjust Smoothing Responsiveness
Lower alpha = smoother but slower:
```typescript
percentMatchSmoothingAlpha: 0.35 → 0.2   // More stable, slower
```

Higher alpha = faster but jittery:
```typescript
percentMatchSmoothingAlpha: 0.35 → 0.5   // More responsive, less stable
```

---

## Summary

The **percent_match** metric provides a comprehensive, smoothly degrading quality score that:

1. ✅ **Combines multiple alignment factors** (position, rotation, scale, lighting, features, boundaries)
2. ✅ **Uses exponential decay** for unbounded, ML-friendly feedback
3. ✅ **Applies EMA smoothing** to prevent jitter
4. ✅ **Provides clear thresholds** (70% for OUTSIDE status)
5. ✅ **Remains stable when calibrated** (95%+ with normal perturbations)
6. ✅ **Degrades gracefully** as misalignment increases
7. ✅ **Is fully configurable** via backend and frontend parameters

This makes it ideal for production ML systems that require precise, stable camera alignment feedback.

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | Initial | Feature matching based percent_match |
| 2.0 | Update | Multi-component with linear decay |
| 3.0 | Update | Exponential decay implementation |
| 3.1 | Update | Added image quality (lighting) metrics |
| 3.2 | Latest | Gentler slopes + percent_match smoothing |

---

**Last Updated:** October 22, 2025  
**Configuration:** Exponential Decay with Smoothing  
**Current Sigma Values:** 50px, 10°, 6%, 30%  
**Status Threshold:** 70%

