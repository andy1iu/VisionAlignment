# Percent Match Equation - Complete Reference

## Current Equation (Final Version with All Components)

### Formula

```
percent_match = 100 × [
    exp(-(distance/20)²)           × 0.39 +    // Position quality
    exp(-(|rotation|/5)²)          × 0.39 +    // Rotation quality
    exp(-(|scale-1.0|/0.03)²)      × 0.10 +    // Scale quality
    exp(-(lighting_dev/20)²)       × 0.03 +    // Image quality (NEW)
    (inliers/matches)              × 0.05 +    // Feature matching
    boundary_check                 × 0.04      // Boundary check
]

Where:
    distance = √(x² + y²)                      [pixels]
    rotation                                    [degrees]
    scale                                       [ratio]
    lighting_dev = avg(|Δbrightness%|, |Δcontrast%|, |Δsaturation%|)
    boundary_check = 1.0 (inside) or 0.5 (outside)
```

### In LaTeX

\[
\text{percent\_match} = 100 \times \left[
\begin{aligned}
&0.39 \times e^{-\left(\frac{\sqrt{x^2 + y^2}}{20}\right)^2} + \\
&0.39 \times e^{-\left(\frac{|\theta|}{5}\right)^2} + \\
&0.10 \times e^{-\left(\frac{|s - 1.0|}{0.03}\right)^2} + \\
&0.03 \times e^{-\left(\frac{L}{20}\right)^2} + \\
&0.05 \times \frac{n_{\text{inliers}}}{n_{\text{matches}}} + \\
&0.04 \times b
\end{aligned}
\right]
\]

Where \(L = \frac{|\Delta B| + |\Delta C| + |\Delta S|}{3}\) (average lighting deviation %)

## Component Explanations

### 1. Position Quality (39% weight) ⭐ CRITICAL

**What it measures:** How far the camera has shifted from the calibrated position.

**Formula:**
```python
distance = √(x_offset² + y_offset²)
position_quality = exp(-(distance / 20)²)
```

**Examples:**
- 0px → 100% quality (perfect)
- 10px → 77.9% quality (good)
- 20px → 36.8% quality (noticeable)
- 40px → 1.8% quality (poor)
- 80px → 0.0003% quality (catastrophic)

**Why it matters for ML:** Position misalignment directly affects where objects appear in the image, causing ML models to fail.

### 2. Rotation Quality (39% weight) ⭐ CRITICAL

**What it measures:** How much the camera has rotated from calibrated orientation.

**Formula:**
```python
rotation_quality = exp(-(|rotation_degrees| / 5)²)
```

**Examples:**
- 0° → 100% quality (perfect)
- 2.5° → 60.7% quality (acceptable)
- 5° → 36.8% quality (borderline)
- 10° → 1.8% quality (poor)
- 20° → 0.0003% quality (catastrophic)

**Why it matters for ML:** Rotation changes object orientation, causing features to appear in wrong locations.

### 3. Scale Quality (10% weight)

**What it measures:** How much closer/farther the camera is compared to calibration.

**Formula:**
```python
scale_deviation = |scale_factor - 1.0|
scale_quality = exp(-(scale_deviation / 0.03)²)
```

**Examples:**
- 1.00 → 100% quality (perfect distance)
- 1.015 → 60.7% quality (1.5% closer)
- 1.03 → 36.8% quality (3% closer)
- 1.06 → 1.8% quality (6% closer)
- 1.10 → 0.01% quality (10% closer - bad)

**Why it matters for ML:** Scale changes object size, but ML models are often scale-invariant to some degree.

### 4. Image Quality / Lighting (3% weight) 🆕 NEW

**What it measures:** How much the lighting conditions differ from the master calibration image.

**Formula:**
```python
brightness_deviation = |brightness_current% - brightness_master%|
contrast_deviation = |contrast_current% - contrast_master%|
saturation_deviation = |saturation_current% - saturation_master%|

avg_lighting_dev = (brightness_deviation + contrast_deviation + saturation_deviation) / 3

lighting_quality = exp(-(avg_lighting_dev / 20)²)
```

**Examples:**
- 0% avg deviation → 100% quality (same lighting)
- 10% avg deviation → 60.7% quality (noticeable)
- 20% avg deviation → 36.8% quality (significant)
- 40% avg deviation → 1.8% quality (extreme)

**Why it's weighted low (3%):** Lighting affects ML but is less critical than position/rotation. Many ML models are partially lighting-invariant.

**Why it's included:** Even at 3%, it helps detect when lighting has changed dramatically (e.g., different time of day, turned off lights).

### 5. Feature Matching Quality (5% weight)

**What it measures:** How well SIFT/ORB keypoints match between master and current image.

**Process:**
1. Extract distinctive keypoints from both images
2. Match keypoints based on their descriptors
3. Use RANSAC to find geometrically consistent matches (inliers)
4. Quality = inliers / total_matches

**Formula:**
```python
feature_quality = num_inliers / num_total_matches
```

**Examples:**
- 45/50 matches → 90% quality
- 40/50 matches → 80% quality
- 30/50 matches → 60% quality

**Why it's weighted low (5%):** High feature matching doesn't mean good alignment! Features can match even with 50px misalignment.

**Why it's included:** It's a sanity check - if features don't match AT ALL, something is very wrong (wrong object, occlusion).

### 6. Boundary Check (4% weight)

**What it measures:** Whether the calibrated region is still fully visible in the camera frame.

**States:**
- **INSIDE (1.0):** All 4 corner points are within image bounds (with 20px margin)
- **OUTSIDE (0.5):** One or more corners are cut off at image edges

**Formula:**
```python
boundary_quality = 1.0 if all_corners_inside else 0.5
```

**Why it's weighted low (4%):** It's a binary check - either the region is visible or it's not.

**Why it's included:** If the region goes outside the frame, alignment is impossible to measure accurately.

## Weight Distribution Summary

| Component | Weight | Priority | Purpose |
|-----------|--------|----------|---------|
| **Position** | 39% | ⭐⭐⭐ | Main alignment factor for ML |
| **Rotation** | 39% | ⭐⭐⭐ | Main orientation factor for ML |
| **Scale** | 10% | ⭐⭐ | Distance/zoom detection |
| **Lighting** | 3% | ⭐ | Environment change detection |
| **Features** | 5% | ⭐ | Tracking sanity check |
| **Boundary** | 4% | ⭐ | Visibility check |
| **TOTAL** | **100%** | | |

## Example Calculations

### Example 1: Perfect Alignment
```
Input:
  Position: (0, 0)px
  Rotation: 0°
  Scale: 1.00
  Lighting deviation: 2%
  Features: 95% matched
  Boundary: Inside

Calculation:
  pos = exp(0) = 1.0000
  rot = exp(0) = 1.0000
  scale = exp(0) = 1.0000
  lighting = exp(-(2/20)²) = exp(-0.01) = 0.9900
  feature = 0.95
  boundary = 1.0

  percent_match = (1.0×0.39 + 1.0×0.39 + 1.0×0.10 + 
                   0.99×0.03 + 0.95×0.05 + 1.0×0.04) × 100
                = (0.39 + 0.39 + 0.10 + 0.0297 + 0.0475 + 0.04) × 100
                = 0.997 × 100
                = 99.7%

Result: ✅ Nearly perfect - excellent for ML
```

### Example 2: Slight Misalignment, Good Lighting
```
Input:
  Position: (8, 6)px → 10px distance
  Rotation: 2°
  Scale: 1.01
  Lighting deviation: 5%
  Features: 95% matched
  Boundary: Inside

Calculation:
  pos = exp(-(10/20)²) = 0.7788
  rot = exp(-(2/5)²) = 0.8521
  scale = exp(-(0.01/0.03)²) = 0.8948
  lighting = exp(-(5/20)²) = exp(-0.0625) = 0.9394
  feature = 0.95
  boundary = 1.0

  percent_match = (0.7788×0.39 + 0.8521×0.39 + 0.8948×0.10 + 
                   0.9394×0.03 + 0.95×0.05 + 1.0×0.04) × 100
                = (0.3037 + 0.3323 + 0.0895 + 0.0282 + 0.0475 + 0.04) × 100
                = 0.841 × 100
                = 84.1%

Result: ✅ Good alignment - suitable for ML
```

### Example 3: Moderate Misalignment, Poor Lighting
```
Input:
  Position: (25, 30)px → 39px distance
  Rotation: 8°
  Scale: 1.05
  Lighting deviation: 25%
  Features: 90% matched
  Boundary: Inside

Calculation:
  pos = exp(-(39/20)²) = 0.0224
  rot = exp(-(8/5)²) = 0.0773
  scale = exp(-(0.05/0.03)²) = 0.0621
  lighting = exp(-(25/20)²) = exp(-1.5625) = 0.2096
  feature = 0.90
  boundary = 1.0

  percent_match = (0.0224×0.39 + 0.0773×0.39 + 0.0621×0.10 + 
                   0.2096×0.03 + 0.90×0.05 + 1.0×0.04) × 100
                = (0.0087 + 0.0301 + 0.0062 + 0.0063 + 0.045 + 0.04) × 100
                = 0.136 × 100
                = 13.6%

Result: ❌ Poor alignment AND poor lighting - NOT suitable for ML
```

### Example 4: Extreme Vertical Misalignment, Perfect Lighting
```
Input:
  Position: (0, 120)px → 120px distance (Y-axis only!)
  Rotation: 1°
  Scale: 1.00
  Lighting deviation: 0%
  Features: 95% matched
  Boundary: Inside

Calculation:
  pos = exp(-(120/20)²) = exp(-36) ≈ 0
  rot = exp(-(1/5)²) = 0.9608
  scale = exp(0) = 1.0
  lighting = exp(0) = 1.0
  feature = 0.95
  boundary = 1.0

  percent_match = (≈0×0.39 + 0.9608×0.39 + 1.0×0.10 + 
                   1.0×0.03 + 0.95×0.05 + 1.0×0.04) × 100
                = (0 + 0.3747 + 0.10 + 0.03 + 0.0475 + 0.04) × 100
                = 0.592 × 100
                = 59.2%

Result: ❌ Extreme single-axis misalignment detected!
(Even though lighting is perfect and features match, position dominates)
```

### Example 5: Catastrophic Everything
```
Input:
  Position: (100, 80)px → 128px distance
  Rotation: 25°
  Scale: 1.15
  Lighting deviation: 50%
  Features: 85% matched
  Boundary: Outside (0.5)

Calculation:
  pos = exp(-(128/20)²) ≈ 0
  rot = exp(-(25/5)²) ≈ 0
  scale = exp(-(0.15/0.03)²) ≈ 0
  lighting = exp(-(50/20)²) = exp(-6.25) = 0.0019
  feature = 0.85
  boundary = 0.5

  percent_match = (0×0.39 + 0×0.39 + 0×0.10 + 
                   0.0019×0.03 + 0.85×0.05 + 0.5×0.04) × 100
                = (0 + 0 + 0 + 0.000057 + 0.0425 + 0.02) × 100
                = 0.063 × 100
                = 6.3%

Result: ❌ Catastrophic failure - ML will completely fail
```

## Configuration

```python
# In backend/alignment_algorithm.py
"alignment_quality": {
    # Sigma values for exponential decay
    "position_sigma_pixels": 20.0,           # Strictness for position
    "rotation_sigma_degrees": 5.0,           # Strictness for rotation
    "scale_sigma": 0.03,                     # Strictness for scale (3%)
    "lighting_sigma_percent": 20.0,          # Strictness for lighting (20%)
    
    # Weights (must sum to 1.0)
    "position_weight": 0.39,                 # Position quality
    "rotation_weight": 0.39,                 # Rotation quality
    "scale_weight": 0.10,                    # Scale quality
    "lighting_weight": 0.03,                 # Lighting quality (NEW)
    "feature_weight": 0.05,                  # Feature matching
    "boundary_weight": 0.04,                 # Boundary check
    
    "success_threshold": 80.0,               # Minimum for "success"
    "use_exponential_decay": True            # Use exponential (recommended)
}
```

## Tuning Guidelines

### For High-Precision ML (Strict)
```python
"position_sigma_pixels": 10.0,      # Tighter position tolerance
"rotation_sigma_degrees": 3.0,      # Tighter rotation tolerance
"lighting_sigma_percent": 10.0,     # Tighter lighting tolerance
"success_threshold": 90.0           # Higher bar
```

### For Robust ML (Lenient)
```python
"position_sigma_pixels": 30.0,      # More forgiving position
"rotation_sigma_degrees": 8.0,      # More forgiving rotation
"lighting_sigma_percent": 30.0,     # More forgiving lighting
"success_threshold": 70.0           # Lower bar
```

### Increase Lighting Importance
```python
"lighting_weight": 0.08,            # Increase from 3% to 8%
"position_weight": 0.36,            # Decrease from 39% to 36%
"rotation_weight": 0.36,            # Decrease from 39% to 36%
# (Ensure weights still sum to 1.0)
```

## Why These Specific Weights?

### Position + Rotation = 78% (Combined)
- **ML models are VERY sensitive** to camera position and orientation
- Even 10px or 5° misalignment can cause catastrophic failures
- These are the PRIMARY factors for ML performance

### Scale = 10%
- **ML models have SOME scale invariance** built-in
- Moderate scale changes (±5%) are often tolerable
- Still important but less critical than position/rotation

### Lighting = 3%
- **ML models trained with data augmentation** can handle lighting variation
- Extreme lighting changes (>40% deviation) still matter
- Small weight because it's a secondary factor

### Features = 5%
- **Sanity check only** - good features don't mean good alignment
- Helps detect tracking loss or wrong object
- Not directly relevant to ML performance

### Boundary = 4%
- **Binary check** - region is either visible or not
- If outside frame, alignment can't be measured
- Small weight because it's rare in normal operation

## Related Documentation
- `IMPROVED_PERCENT_MATCH_EQUATION.md` - Detailed mathematical analysis
- `PERCENT_MATCH_FIX.md` - Original problem and fix
- `backend/alignment_algorithm.py` - Implementation

