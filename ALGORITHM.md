# Vision Alignment Algorithm Documentation

## Complete Technical Reference for Ford Vision Alignment System

**Version:** 2.0  
**Last Updated:** October 22, 2025  
**Author:** Ford Vision Alignment Team

---

## Table of Contents

1. [Overview](#overview)
2. [System Architecture](#system-architecture)
3. [Alignment Methods](#alignment-methods)
4. [Quality Metrics](#quality-metrics)
5. [Movement Instructions](#movement-instructions)
6. [Configuration Parameters](#configuration-parameters)
7. [Implementation Details](#implementation-details)
8. [Usage Examples](#usage-examples)
9. [Performance Characteristics](#performance-characteristics)
10. [Troubleshooting](#troubleshooting)

---

## Overview

### Purpose

The Vision Alignment Algorithm is a computer vision system designed for high-precision alignment detection in manufacturing environments. It combines multiple CV techniques to detect position, rotation, and scale offsets between a live camera feed and a calibrated master template.

### Key Features

- **Multi-Method Alignment**: Supports 4 distinct alignment methods (Template Matching, ECC, Hybrid, Region Calibration)
- **6-Component Quality Scoring**: Position, Rotation, Scale, Lighting, Feature Matching, Boundary
- **Real-Time Performance**: Optimized for manufacturing line speeds
- **Robust to Environmental Variations**: Handles lighting changes, minor occlusions, and noise
- **Precise Movement Instructions**: Generates camera movement commands in mm and degrees

### Core Capabilities

| Capability | Specification |
|------------|---------------|
| Position Accuracy | ±0.146 mm (1 pixel) |
| Rotation Accuracy | ±0.2° |
| Scale Detection Range | 0.8x - 1.2x |
| Processing Speed | 50-200ms per frame |
| Resolution Support | 540x720 (or configurable) |
| Lighting Tolerance | ±30% brightness/contrast variation |

---

## System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Input Image (BGR)                         │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              Image Preprocessing                             │
│  • Grayscale Conversion                                      │
│  • Gaussian Blur (noise reduction)                           │
│  • Histogram Equalization (optional, method-dependent)       │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│            Alignment Method Selection                        │
│                                                              │
│  ┌──────────────┬──────────────┬──────────────┬──────────┐  │
│  │   Template   │     ECC      │    Hybrid    │  Region  │  │
│  │   Matching   │  Alignment   │              │Calibrate │  │
│  └──────────────┴──────────────┴──────────────┴──────────┘  │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              Transformation Estimation                       │
│  • Position Offset (x, y) in pixels                          │
│  • Rotation Offset (θ) in degrees                            │
│  • Scale Factor (s)                                          │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│               Quality Assessment                             │
│  • Position Quality (37% weight)                             │
│  • Rotation Quality (37% weight)                             │
│  • Scale Quality (10% weight)                                │
│  • Lighting Quality (7% weight)                              │
│  • Feature Quality (5% weight)                               │
│  • Boundary Quality (4% weight)                              │
│  ────────────────────────────────────────                    │
│  • Percent Match = Weighted Average × 100                    │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│           Movement Instruction Generation                    │
│  • moveRight (mm)                                            │
│  • moveUp (mm)                                               │
│  • rotateCCW (degrees)                                       │
│  • moveCloser (mm)                                           │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                  AlignmentResult Output                      │
│  • success (bool)                                            │
│  • percent_match (0-100)                                     │
│  • confidence (0-1)                                          │
│  • offsets & instructions                                    │
│  • metadata & timing                                         │
└─────────────────────────────────────────────────────────────┘
```

### Class Structure

```python
# Core Data Structures
@dataclass
class AlignmentResult:
    success: bool
    percent_match: float           # 0-100
    confidence: float              # 0-1
    method_used: str
    position_offset: Tuple[float, float]  # (x, y) pixels
    rotation_offset: float         # degrees
    scale_factor: float
    instructions: Dict[str, float]
    keypoints_matched: int
    processing_time: float
    timestamp: str
    lighting_offset: Optional[Dict[str, float]]

@dataclass
class MasterTemplate:
    template_id: str
    image: np.ndarray              # Preprocessed image
    raw_image: np.ndarray          # Raw grayscale
    features: Dict[str, Any]       # SIFT, ORB, Harris features
    metadata: Dict[str, Any]
    created_at: str
    calibration_points: Optional[np.ndarray]  # For region calibration
    calibration_roi: Optional[np.ndarray]

class AlignmentMethod(Enum):
    TEMPLATE_MATCHING = "template_matching"
    HYBRID = "hybrid"
    ECC_ALIGNMENT = "ecc_alignment"
    REGION_CALIBRATION = "region_calibration"
```

---

## Alignment Methods

### 1. Template Matching

**Method:** Multi-scale, multi-rotation template matching using normalized cross-correlation.

**Algorithm:**
```
FOR each scale in [0.8, 0.9, 1.0, 1.1, 1.2]:
    FOR each rotation in [-45°, -44°, ..., +45°]:
        1. Resize template to scale
        2. Rotate template by rotation angle
        3. Apply cv2.matchTemplate() with CCOEFF_NORMED and CCORR_NORMED
        4. Record best match score and location
    END FOR
END FOR

5. Perform sub-pixel refinement around best match
6. Calculate position offset from image center
7. Return best rotation, scale, and position
```

**Strengths:**
- Good for finding objects in cluttered scenes
- Robust to scale and rotation variations
- No feature detection required

**Weaknesses:**
- Computationally expensive (91 rotations × 5 scales = 455 iterations)
- Can fail with extreme rotations (>45°)
- Sensitive to lighting changes

**Use Cases:**
- Initial rough alignment
- Scenes with distinctive templates
- When feature detection fails

---

### 2. ECC Alignment (Enhanced Correlation Coefficient)

**Method:** Iterative optimization to find the best warp transformation that maximizes correlation.

**Algorithm:**
```
1. Preprocess images:
   - Convert to grayscale (NO histogram equalization)
   - Apply Gaussian blur (5×5 kernel)
   - Normalize to [0, 1]

2. Estimate initial rotation using contour analysis:
   - Find largest rectangular contour in both images
   - Calculate angle difference
   - Generate rotation candidates (handling 90° ambiguity)

3. FOR each rotation candidate:
   a. Initialize warp matrix:
      - If candidate exists: set rotation component
      - Else: use identity matrix
   
   b. Run cv2.findTransformECC():
      - Motion type: EUCLIDEAN (rotation + translation)
      - Max iterations: 100
      - Convergence epsilon: 1e-6
      - Gaussian filter size: 5
   
   c. Calculate rotation preference score:
      score = correlation - weight × (rotation / limit)
   
   d. Record result
END FOR

4. Select best result:
   - Prefer higher score (adjusted correlation)
   - Tie-break: prefer smaller rotation angle
   - If large rotation (>60°) with low confidence:
     → Prefer near-zero rotation candidate if within tolerance

5. Extract transformation:
   - Position: Use contour centers for large rotations (>5°)
              Use warp translation directly for small rotations
   - Rotation: atan2(warp[1,0], warp[0,0]) in degrees
   - Scale: Always 1.0 (Euclidean motion model)

6. Calculate lighting offset from image quality metrics
```

**Strengths:**
- Highly accurate for small transformations
- Sub-pixel precision
- Handles lighting variations better than template matching
- Faster than multi-scale template matching

**Weaknesses:**
- Can fail with large rotations (>60°)
- Requires good initial estimate for fast convergence
- Assumes same scale (no scale estimation)

**Use Cases:**
- Fine alignment after initial positioning
- Small adjustments (<10° rotation, <50px translation)
- Preferred method for production monitoring

**Configuration:**
```python
"ecc": {
    "motion": cv2.MOTION_EUCLIDEAN,
    "max_iterations": 100,
    "epsilon": 1e-6,
    "pre_blur_kernel": (5, 5),
    "gauss_filter_size": 5,
    "min_correlation": 0.5,
    "selection_tolerance": 0.015,
    "rotation_preference_weight": 0.05,
    "rotation_preference_limit": 60.0
}
```

---

### 3. Hybrid Alignment

**Method:** Weighted combination of ECC and Template Matching results.

**Algorithm:**
```
1. Run ECC Alignment → result_ecc
2. Run Template Matching → result_tm

3. Calculate weighted percent_match:
   weighted_match = (result_ecc.percent_match × 0.7 +
                    result_tm.percent_match × 0.3)

4. Calculate weighted confidence:
   weighted_confidence = (result_ecc.confidence × 0.7 +
                         result_tm.confidence × 0.3)

5. Select pose from preferred method:
   - Prefer ECC for position, rotation, scale
   - Override rotation with Template Matching if:
     • Rotation gap > 40°
     • TM succeeded
     • Confidence margin ≤ 0.15

6. Force scale = 1.0 if:
   - Rotation < 5° (likely pure translation)
   - Template matching scale differs significantly from 1.0
   
   Rationale: Template matching finds spurious scale changes
              for pure translations

7. Return combined result
```

**Strengths:**
- Best of both methods
- Handles both large and small transformations
- Cross-validation between methods
- More robust than single method

**Weaknesses:**
- Slower (runs two methods)
- More complex logic
- Can produce inconsistent results if methods disagree significantly

**Use Cases:**
- Default method for unknown scenarios
- When reliability is more important than speed
- Initial alignment in production

**Configuration:**
```python
"hybrid": {
    "weights": {
        "ecc_alignment": 0.7,
        "template_matching": 0.3
    },
    "min_confidence": 0.5
}
```

---

### 4. Region Calibration Alignment

**Method:** SIFT feature matching with perspective transform using 4-point calibration region.

**Algorithm:**
```
CALIBRATION PHASE:
1. User selects 4 corner points [TL, TR, BR, BL] on master image
2. Extract ROI using perspective transform:
   - Calculate ROI width/height from point distances
   - Warp master image to extract aligned ROI
3. Extract SIFT features from ROI
4. Calculate master image quality metrics
5. Store calibration metadata:
   - calibration_points: original 4 points
   - calibration_center: mean of 4 points
   - calibration_roi: extracted ROI image
   - roi_size: (width, height)
   - master_quality: {brightness, contrast, clipping, saturation, focus, sharpness}

ALIGNMENT PHASE:
1. Extract SIFT features from live image (full frame)
2. Match features using FLANN matcher:
   - KD-Tree index with 5 trees
   - Search checks: 50
   - Lowe's ratio test: 0.7

3. Find homography (ROI → Live Image):
   homography, mask = cv2.findHomography(roi_pts, live_pts, RANSAC, 5.0)

4. Transform ROI corners to live image space:
   current_corners = perspectiveTransform(roi_corners, homography)

5. Calculate transformation metrics:
   
   a) Position Offset:
      current_center = mean(current_corners)
      position_offset = current_center - calibration_center
      position_distance = sqrt(offset_x² + offset_y²)
   
   b) Rotation Offset:
      top_edge = current_corners[1] - current_corners[0]
      rotation = atan2(top_edge.y, top_edge.x)
      rotation_deg = normalize_to_[-180, 180]
   
   c) Scale Factor:
      current_width = norm(current_corners[1] - current_corners[0])
      current_height = norm(current_corners[3] - current_corners[0])
      scale_x = current_width / roi_width
      scale_y = current_height / roi_height
      scale_factor = (scale_x + scale_y) / 2

6. Extract aligned current ROI:
   inverse_homography = getPerspectiveTransform(current_corners, roi_corners)
   current_roi = warpPerspective(live_image, inverse_homography, roi_size)

7. Calculate current image quality metrics:
   current_quality = calculate_image_quality(current_roi)

8. Calculate lighting offset:
   For each metric (brightness, contrast, saturation):
      percent_diff = ((current - master) / master) × 100

9. Calculate quality components (see Quality Metrics section)

10. Combine into final percent_match:
    percent_match = (position_quality × 0.37 +
                     rotation_quality × 0.37 +
                     scale_quality × 0.10 +
                     lighting_quality × 0.07 +
                     feature_quality × 0.05 +
                     boundary_quality × 0.04) × 100
```

**Strengths:**
- Most accurate method (uses SIFT + perspective transform)
- Robust to occlusions (RANSAC filtering)
- Handles scale changes well
- Comprehensive quality assessment (6 components)
- User-defined ROI allows focusing on critical features

**Weaknesses:**
- Requires manual calibration (4-point selection)
- Slower than ECC (feature extraction + matching)
- Requires sufficient texture in calibration region
- Can fail if region moves outside image bounds

**Use Cases:**
- High-precision manufacturing alignment
- Quality control stations
- Assembly verification
- When manual calibration is acceptable
- **RECOMMENDED for production use**

**Configuration:**
```python
"sift": {
    "max_features": 500,
    "contrast_threshold": 0.02,
    "edge_threshold": 6,
    "sigma": 1.6,
    "min_match_count": 6,
    "ratio_threshold": 0.7
}

"alignment_quality": {
    "position_sigma_pixels": 50.0,
    "rotation_sigma_degrees": 10.0,
    "scale_sigma": 0.06,
    "lighting_sigma_percent": 30.0,
    "position_weight": 0.37,
    "rotation_weight": 0.37,
    "scale_weight": 0.10,
    "lighting_weight": 0.07,
    "feature_weight": 0.05,
    "boundary_weight": 0.04,
    "success_threshold": 80.0,
    "outside_threshold": 70.0,
    "use_exponential_decay": True
}
```

---

## Quality Metrics

### Overview

The Region Calibration method uses a **6-component weighted quality scoring system** to calculate the final `percent_match` value.

### Component Breakdown

| Component | Weight | Purpose |
|-----------|--------|---------|
| Position Quality | 37% | Measures position deviation from calibration |
| Rotation Quality | 37% | Measures rotation deviation from calibration |
| Scale Quality | 10% | Measures scale deviation from ideal (1.0) |
| Lighting Quality | 7% | Measures image quality deviation (brightness/contrast/saturation) |
| Feature Quality | 5% | Measures SIFT feature matching success |
| Boundary Quality | 4% | Checks if region is geometrically inside frame |

**Total:** 100%

---

### 1. Position Quality (37% weight)

**Calculation:**

```python
# Raw deviation
position_distance = sqrt(offset_x² + offset_y²)

# Quality calculation
if use_exponential_decay:
    # Gaussian decay: smooth, unbounded
    position_quality = exp(-(position_distance / position_sigma)²)
else:
    # Linear decay: hard cap at max_deviation
    max_deviation = position_sigma × 2.5
    position_quality = max(0, 1 - min(1, position_distance / max_deviation))
```

**Default Parameters:**
- `position_sigma_pixels`: 50.0
- `use_exponential_decay`: True

**Interpretation:**

| Distance | Exponential Quality | Linear Quality (max=125px) |
|----------|---------------------|----------------------------|
| 0 px | 100% | 100% |
| 11 px | 95% | 91% |
| 16 px | 90% | 87% |
| 25 px | 78% | 80% |
| 50 px | 37% | 60% |
| 75 px | 8% | 40% |
| 100 px | 1% | 20% |
| 125 px | 0.1% | 0% (capped) |
| 200 px | 0.0002% | 0% (capped) |

**Why Exponential is Better:**
- 100px misalignment is **significantly worse** than 50px (not capped at 0%)
- Smooth degradation without hard boundaries
- Better for machine learning models (continuous gradient)

---

### 2. Rotation Quality (37% weight)

**Calculation:**

```python
# Raw deviation
rotation_abs = abs(rotation_offset)  # degrees

# Quality calculation
if use_exponential_decay:
    rotation_quality = exp(-(rotation_abs / rotation_sigma)²)
else:
    max_deviation = rotation_sigma × 3.0
    rotation_quality = max(0, 1 - min(1, rotation_abs / max_deviation))
```

**Default Parameters:**
- `rotation_sigma_degrees`: 10.0
- `use_exponential_decay`: True

**Interpretation:**

| Rotation | Exponential Quality | Linear Quality (max=30°) |
|----------|---------------------|--------------------------|
| 0° | 100% | 100% |
| 5° | 78% | 83% |
| 6.6° | 66% | 78% |
| 10° | 37% | 67% |
| 15° | 11% | 50% |
| 20° | 2% | 33% |
| 30° | 0.1% | 0% (capped) |
| 45° | 0.0002% | 0% (capped) |

---

### 3. Scale Quality (10% weight)

**Calculation:**

```python
# Raw deviation
scale_deviation = abs(scale_factor - 1.0)

# Quality calculation
if use_exponential_decay:
    scale_quality = exp(-(scale_deviation / scale_sigma)²)
else:
    max_deviation = scale_sigma × 3.3
    scale_quality = max(0, 1 - min(1, scale_deviation / max_deviation))
```

**Default Parameters:**
- `scale_sigma`: 0.06 (6%)
- `use_exponential_decay`: True

**Interpretation:**

| Scale Factor | Scale Deviation | Exponential Quality | Linear Quality |
|--------------|-----------------|---------------------|----------------|
| 1.00 | 0% | 100% | 100% |
| 1.03 / 0.97 | 3% | 78% | 85% |
| 1.04 / 0.96 | 4% | 66% | 80% |
| 1.06 / 0.94 | 6% | 37% | 70% |
| 1.10 / 0.90 | 10% | 8% | 49% |
| 1.15 / 0.85 | 15% | 0.8% | 24% |
| 1.20 / 0.80 | 20% | 0.03% | 0% (capped) |

---

### 4. Lighting Quality (7% weight)

**Calculation:**

```python
# Calculate percentage deviations for each metric
brightness_dev = abs((current_brightness - master_brightness) / master_brightness × 100)
contrast_dev = abs((current_contrast - master_contrast) / master_contrast × 100)
saturation_dev = abs((current_saturation - master_saturation) / master_saturation × 100)

# Average deviation
avg_lighting_dev = (brightness_dev + contrast_dev + saturation_dev) / 3.0

# Quality calculation
if use_exponential_decay:
    lighting_quality = exp(-(avg_lighting_dev / lighting_sigma)²)
else:
    max_deviation = lighting_sigma × 2.5
    lighting_quality = max(0, 1 - min(1, avg_lighting_dev / max_deviation))
```

**Default Parameters:**
- `lighting_sigma_percent`: 30.0
- `use_exponential_decay`: True

**Image Quality Metrics:**

| Metric | Calculation | Meaning |
|--------|-------------|---------|
| **Brightness** | mean(pixel_values) | Average intensity (0-255) |
| **Contrast** | std(pixel_values) | Standard deviation of intensity |
| **Saturation** | entropy(histogram) | Information content / histogram spread |
| **Clipping** | percentage of pixels at 0 or 255 | Over/under exposure |
| **Focus** | variance(Laplacian) | Edge sharpness |
| **Sharpness** | mean(gradient_magnitude) | Overall edge strength |

**Interpretation:**

| Avg Deviation | Exponential Quality | Meaning |
|---------------|---------------------|---------|
| 0% | 100% | Perfect match |
| 15% | 78% | Slight lighting change |
| 20% | 66% | Moderate lighting change |
| 30% | 37% | Significant lighting change |
| 50% | 8% | Major lighting change |
| 75% | 2% | Extreme lighting change |

---

### 5. Feature Quality (5% weight)

**Calculation:**

```python
# Feature matching metrics
inliers = sum(RANSAC_mask)  # Number of inlier matches
total_matches = len(good_matches)  # Total good matches after Lowe's ratio test
match_ratio = inliers / total_matches

# Quality calculation with baseline
baseline_match_ratio = 0.70  # Expected minimum for well-aligned regions

if match_ratio >= baseline_match_ratio:
    # Above baseline: excellent (90-100%)
    feature_quality = 0.9 + 0.1 × ((match_ratio - baseline) / (1.0 - baseline))
else:
    # Below baseline: penalize proportionally
    feature_quality = (match_ratio / baseline) × 0.9
```

**Interpretation:**

| Match Ratio | Feature Quality | Meaning |
|-------------|-----------------|---------|
| 100% | 100% | All matches are inliers (perfect) |
| 90% | 97% | Excellent matching |
| 85% | 95% | Excellent matching |
| 70% | 90% | Baseline (good alignment) |
| 60% | 77% | Below baseline |
| 50% | 64% | Poor matching |
| 30% | 39% | Very poor matching |

**Why This Matters:**
- RANSAC inlier ratio indicates geometric consistency
- Low ratios suggest occlusions, poor texture, or misalignment
- Stochastic nature means variability even with perfect alignment

---

### 6. Boundary Quality (4% weight)

**Calculation:**

```python
# Check if all corners are inside frame with margin
margin = 20  # pixels
img_h, img_w = image.shape[:2]

geometrically_inside = (
    all(corner_x >= margin) and
    all(corner_x < img_w - margin) and
    all(corner_y >= margin) and
    all(corner_y < img_h - margin)
)

boundary_quality = 1.0 if geometrically_inside else 0.5
```

**Interpretation:**

| Condition | Quality | Impact on Total Score |
|-----------|---------|----------------------|
| All corners ≥20px from edge | 100% | +4% |
| Any corner <20px from edge | 50% | +2% (loses 2%) |
| Corners outside frame | 0-50% | Variable |

**Note:** This is a binary/ternary check, not a smooth degradation.

---

### Final Percent Match Calculation

```python
percent_match = (
    position_quality × 0.37 +
    rotation_quality × 0.37 +
    scale_quality × 0.10 +
    lighting_quality × 0.07 +
    feature_quality × 0.05 +
    boundary_quality × 0.04
) × 100.0
```

### Success Determination

```python
# Alignment is considered successful if:
success = (percent_match >= success_threshold)  # Default: 80.0

# Region status (INSIDE vs OUTSIDE) determined by:
status = "INSIDE" if percent_match >= outside_threshold else "OUTSIDE"
# Default: outside_threshold = 70.0
```

### Example Calculation

**Scenario:** Small misalignment after calibration

| Component | Raw Value | Quality | Weighted Contribution |
|-----------|-----------|---------|----------------------|
| Position | 5px | 98% | 0.98 × 0.37 = 36.3% |
| Rotation | 2° | 96% | 0.96 × 0.37 = 35.5% |
| Scale | 1.02 (2% deviation) | 89% | 0.89 × 0.10 = 8.9% |
| Lighting | 8% deviation | 93% | 0.93 × 0.07 = 6.5% |
| Features | 85% match ratio | 95% | 0.95 × 0.05 = 4.8% |
| Boundary | Inside | 100% | 1.0 × 0.04 = 4.0% |
| **TOTAL** | | | **96.0%** |

**Result:** `percent_match = 96.0%`, `success = True`, `status = "INSIDE"`

---

## Movement Instructions

### Coordinate System

```
Image Coordinate System (pixel space):
    0,0 ────────> +X (right)
     │
     │
     │
     ▼ +Y (down)

Camera Movement Coordinate System (physical space):
    ◄──── moveRight (negative) │ moveRight (positive) ────►
                               │
    ▲                          │
    │                          │
    │ moveUp (positive)        │
    │                          │
    ─────────────────────┼─────────────────────
                               │
    │                          │
    │ moveUp (negative)        │
    │                          │
    ▼                          │
```

### Movement Convention

**Position Offset Interpretation:**
- `position_offset.x > 0`: Object drifted RIGHT → Camera should move RIGHT (same direction)
- `position_offset.y > 0`: Object drifted DOWN → Camera should move UP (opposite direction, because +Y is down in image space but camera moves up in physical space)

**Rotation Offset Interpretation:**
- `rotation_offset > 0`: Object rotated CCW → Camera should rotate CW (opposite direction)
- `rotation_offset < 0`: Object rotated CW → Camera should rotate CCW (opposite direction)

### Instruction Generation Algorithm

```python
def _generate_movement_instructions(result: AlignmentResult) -> Dict[str, float]:
    # Configuration
    pixel_to_mm = 0.146  # Conversion factor for 540x720 resolution
    
    # 1. Horizontal Movement
    # Camera moves in SAME direction as object drift
    moveRight = position_offset.x × pixel_to_mm
    
    # 2. Vertical Movement
    # Camera moves in OPPOSITE direction to Y offset (image Y is inverted)
    moveUp = -position_offset.y × pixel_to_mm
    
    # 3. Rotation
    # Camera rotates OPPOSITE to object rotation
    rotateCCW = -rotation_offset
    
    # Normalize rotation to [-90, 90] (exploit symmetry)
    while rotateCCW > 90:
        rotateCCW -= 180
    while rotateCCW < -90:
        rotateCCW += 180
    
    # 4. Distance (Scale-based)
    scale_deadzone = 0.03  # 3% deadzone
    move_closer_gain = 50.0  # mm per scale unit
    
    scale_deviation = scale_factor - 1.0
    
    if abs(scale_deviation) > scale_deadzone:
        # Apply deadzone correction
        if scale_deviation > 0:
            adjusted_deviation = scale_deviation - scale_deadzone
        else:
            adjusted_deviation = scale_deviation + scale_deadzone
        
        # Negative = move away (object too large)
        # Positive = move closer (object too small)
        moveCloser = -adjusted_deviation × move_closer_gain
    else:
        moveCloser = 0.0
    
    # 5. Apply limits
    moveRight = clamp(moveRight, -200, 200)   # ±200mm
    moveUp = clamp(moveUp, -200, 200)         # ±200mm
    rotateCCW = clamp(rotateCCW, -90, 90)     # ±90°
    moveCloser = clamp(moveCloser, -100, 100) # ±100mm
    
    return {
        'moveRight': moveRight,
        'moveUp': moveUp,
        'rotateCCW': rotateCCW,
        'moveCloser': moveCloser
    }
```

### Deadzone Handling

**Purpose:** Avoid unnecessary micro-adjustments within measurement noise.

**Configured Deadzones:**
```python
"movement": {
    "pixel_deadzone": 0.5,        # pixels (not currently used)
    "rotation_deadzone": 0.2,     # degrees (not currently used)
    "scale_deadzone": 0.03,       # 3% scale deviation
    "pixel_to_mm": 0.146,
    "move_closer_gain": 50.0,
    "translation_max": 200.0,     # mm
    "rotation_max": 45.0,         # degrees (note: code uses ±90°)
    "move_closer_max": 100.0      # mm
}
```

**Scale Deadzone Example:**
- `scale_factor = 1.02` (2% deviation) → `moveCloser = 0` (within deadzone)
- `scale_factor = 1.05` (5% deviation) → `moveCloser = -(0.05 - 0.03) × 50 = -1.0 mm` (move away)
- `scale_factor = 0.95` (5% deviation) → `moveCloser = -(-0.05 + 0.03) × 50 = +1.0 mm` (move closer)

### Example Instruction Generation

**Scenario 1: Object drifted right and down**
```
Input:
  position_offset = (20, 30)  # px
  rotation_offset = 0°
  scale_factor = 1.0

Output:
  moveRight = 20 × 0.146 = +2.92 mm  (move camera right)
  moveUp = -30 × 0.146 = -4.38 mm    (move camera down)
  rotateCCW = 0°
  moveCloser = 0 mm
```

**Scenario 2: Object rotated CCW**
```
Input:
  position_offset = (0, 0)
  rotation_offset = +15°  (CCW)
  scale_factor = 1.0

Output:
  moveRight = 0 mm
  moveUp = 0 mm
  rotateCCW = -15°  (rotate camera CW to compensate)
  moveCloser = 0 mm
```

**Scenario 3: Object too large (too close)**
```
Input:
  position_offset = (0, 0)
  rotation_offset = 0°
  scale_factor = 1.10  (10% larger)

Output:
  moveRight = 0 mm
  moveUp = 0 mm
  rotateCCW = 0°
  moveCloser = -(0.10 - 0.03) × 50 = -3.5 mm  (move camera away)
```

---

## Configuration Parameters

### Complete Default Configuration

```python
{
    "template_matching": {
        "methods": [cv2.TM_CCOEFF_NORMED, cv2.TM_CCORR_NORMED],
        "scale_range": (0.8, 1.2),
        "scale_steps": 5,
        "rotation_range": (-45, 45),
        "rotation_steps": 91,
        "min_threshold": 0.5
    },
    
    "ecc": {
        "motion": cv2.MOTION_EUCLIDEAN,
        "max_iterations": 100,
        "epsilon": 1e-6,
        "pre_blur_kernel": (5, 5),
        "gauss_filter_size": 5,
        "min_correlation": 0.5,
        "selection_tolerance": 0.015,
        "rotation_preference_weight": 0.05,
        "rotation_preference_limit": 60.0
    },
    
    "sift": {
        "max_features": 500,
        "contrast_threshold": 0.02,
        "edge_threshold": 6,
        "sigma": 1.6,
        "min_match_count": 6,
        "ratio_threshold": 0.7
    },
    
    "harris": {
        "block_size": 2,
        "ksize": 3,
        "k": 0.04,
        "threshold": 0.01,
        "min_distance": 10
    },
    
    "orb": {
        "nfeatures": 500,
        "scale_factor": 1.2,
        "nlevels": 8,
        "edge_threshold": 31,
        "min_match_count": 10
    },
    
    "hybrid": {
        "weights": {
            "ecc_alignment": 0.7,
            "template_matching": 0.3
        },
        "min_confidence": 0.5
    },
    
    "bounding_box": {
        "canny_low": 60,
        "canny_high": 180,
        "gaussian_blur": (5, 5),
        "min_contour_area": 500.0,
        "area_ratio_range": (0.7, 1.3),
        "preferred_area_ratio_range": (0.8, 1.2),
        "aspect_ratio_tolerance": 0.25,
        "angle_stability_threshold": 5.0,
        "confidence_threshold": 0.6,
        "log_level": logging.INFO
    },
    
    "movement": {
        "pixel_to_mm": 0.146,
        "pixel_deadzone": 0.5,
        "rotation_deadzone": 0.2,
        "scale_deadzone": 0.03,
        "move_closer_gain": 50.0,
        "translation_max": 200.0,
        "rotation_max": 45.0,
        "move_closer_max": 100.0
    },
    
    "alignment_quality": {
        # Sigma parameters for exponential decay
        "position_sigma_pixels": 50.0,
        "rotation_sigma_degrees": 10.0,
        "scale_sigma": 0.06,
        "lighting_sigma_percent": 30.0,
        
        # Component weights (must sum to 1.0)
        "position_weight": 0.37,
        "rotation_weight": 0.37,
        "scale_weight": 0.10,
        "lighting_weight": 0.07,
        "feature_weight": 0.05,
        "boundary_weight": 0.04,
        
        # Thresholds
        "success_threshold": 80.0,
        "outside_threshold": 70.0,
        
        # Decay mode
        "use_exponential_decay": True
    }
}
```

### Tuning Guidelines

**For higher precision requirements:**
```python
"alignment_quality": {
    "success_threshold": 90.0,       # More strict
    "position_sigma_pixels": 30.0,   # Tighter tolerance
    "rotation_sigma_degrees": 5.0,   # Tighter tolerance
}
```

**For more lenient alignment:**
```python
"alignment_quality": {
    "success_threshold": 70.0,       # More lenient
    "position_sigma_pixels": 75.0,   # Wider tolerance
    "rotation_sigma_degrees": 15.0,  # Wider tolerance
}
```

**For different camera resolution (e.g., 1080×1440):**
```python
"movement": {
    "pixel_to_mm": 0.073,  # Half of 0.146 (double resolution)
}
```

---

## Implementation Details

### Feature Extraction

**SIFT (Scale-Invariant Feature Transform):**
```python
sift = cv2.SIFT_create(
    nfeatures=500,
    contrastThreshold=0.02,
    edgeThreshold=6,
    sigma=1.6
)
keypoints, descriptors = sift.detectAndCompute(image, None)
```

**ORB (Oriented FAST and Rotated BRIEF):**
```python
orb = cv2.ORB_create(
    nfeatures=500,
    scaleFactor=1.2,
    nlevels=8,
    edgeThreshold=31
)
keypoints, descriptors = orb.detectAndCompute(image, None)
```

**Harris Corners:**
```python
harris_response = cv2.cornerHarris(
    image,
    blockSize=2,
    ksize=3,
    k=0.04
)
corners = cv2.goodFeaturesToTrack(
    image,
    maxCorners=100,
    qualityLevel=0.01,
    minDistance=10
)
```

### Feature Matching

**FLANN Matcher (for SIFT):**
```python
FLANN_INDEX_KDTREE = 1
index_params = dict(algorithm=FLANN_INDEX_KDTREE, trees=5)
search_params = dict(checks=50)
flann = cv2.FlannBasedMatcher(index_params, search_params)

matches = flann.knnMatch(desc1, desc2, k=2)

# Lowe's ratio test
good_matches = []
for m, n in matches:
    if m.distance < 0.7 * n.distance:
        good_matches.append(m)
```

**Brute Force Matcher (for ORB):**
```python
bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=False)
matches = bf.knnMatch(desc1, desc2, k=2)
```

### Homography Estimation

```python
src_pts = np.float32([kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
dst_pts = np.float32([kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)

homography, mask = cv2.findHomography(
    src_pts, 
    dst_pts, 
    cv2.RANSAC, 
    ransacReprojThreshold=5.0
)
```

### Image Preprocessing

**For Feature-Based Methods (Template Matching, SIFT, ORB):**
```python
def _preprocess_image(image):
    # Convert to grayscale
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    
    # Gaussian blur to reduce noise
    blurred = cv2.GaussianBlur(gray, (3, 3), 0)
    
    # Histogram equalization for better contrast
    equalized = cv2.equalizeHist(blurred)
    
    return equalized
```

**For ECC Alignment:**
```python
def _preprocess_for_ecc(image):
    # Convert to grayscale (NO histogram equalization)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    
    # Gaussian blur
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    
    # Normalize to [0, 1]
    normalized = blurred.astype(np.float32) / 255.0
    
    return normalized
```

**Note:** ECC alignment does NOT use histogram equalization because it destroys spatial alignment information.

---

## Usage Examples

### Example 1: Basic Region Calibration Alignment

```python
import cv2
import numpy as np
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

# Initialize detector
detector = AdvancedAlignmentDetector()

# Load master image
master_image = cv2.imread('master_template.jpg')

# Define calibration points (TL, TR, BR, BL)
calibration_points = np.array([
    [100, 100],  # Top-left
    [500, 100],  # Top-right
    [500, 400],  # Bottom-right
    [100, 400]   # Bottom-left
])

# Add calibration template
success = detector.add_calibration_template(
    template_id='part_001',
    image=master_image,
    calibration_points=calibration_points,
    metadata={'part_name': 'Widget Assembly'}
)

# Load live image
live_image = cv2.imread('live_frame.jpg')

# Detect alignment
result = detector.detect_alignment(
    image=live_image,
    template_id='part_001',
    method=AlignmentMethod.REGION_CALIBRATION
)

# Check results
if result and result.success:
    print(f"Alignment successful!")
    print(f"Percent Match: {result.percent_match:.1f}%")
    print(f"Position Offset: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f}) px")
    print(f"Rotation Offset: {result.rotation_offset:.2f}°")
    print(f"Scale Factor: {result.scale_factor:.3f}")
    print(f"\nMovement Instructions:")
    print(f"  Move Right: {result.instructions['moveRight']:.2f} mm")
    print(f"  Move Up: {result.instructions['moveUp']:.2f} mm")
    print(f"  Rotate CCW: {result.instructions['rotateCCW']:.2f}°")
    print(f"  Move Closer: {result.instructions['moveCloser']:.2f} mm")
else:
    print("Alignment failed!")
```

### Example 2: Hybrid Alignment with Custom Config

```python
# Custom configuration
custom_config = {
    "hybrid": {
        "weights": {
            "ecc_alignment": 0.8,
            "template_matching": 0.2
        }
    },
    "alignment_quality": {
        "success_threshold": 85.0,  # More strict
        "position_sigma_pixels": 40.0,
        "rotation_sigma_degrees": 8.0
    }
}

# Initialize with custom config
detector = AdvancedAlignmentDetector(config=custom_config)

# Add standard template (no calibration points)
detector.add_master_template(
    template_id='part_002',
    image=master_image,
    metadata={'part_name': 'Cover Plate'}
)

# Detect with hybrid method
result = detector.detect_alignment(
    image=live_image,
    template_id='part_002',
    method=AlignmentMethod.HYBRID
)
```

### Example 3: Real-Time Video Processing

```python
import cv2
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

detector = AdvancedAlignmentDetector()

# Setup (calibration phase - run once)
cap = cv2.VideoCapture(0)
ret, calibration_frame = cap.read()

# User selects 4 points interactively (implementation not shown)
calibration_points = get_user_selected_points(calibration_frame)

detector.add_calibration_template(
    template_id='live_part',
    image=calibration_frame,
    calibration_points=calibration_points
)

# Real-time alignment loop
while True:
    ret, frame = cap.read()
    if not ret:
        break
    
    # Detect alignment
    result = detector.detect_alignment(
        image=frame,
        template_id='live_part',
        method=AlignmentMethod.REGION_CALIBRATION
    )
    
    if result:
        # Display results on frame
        cv2.putText(frame, f"Match: {result.percent_match:.1f}%", 
                    (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)
        cv2.putText(frame, f"Rotation: {result.rotation_offset:.1f}°", 
                    (10, 70), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)
        
        # Color-code success
        color = (0, 255, 0) if result.success else (0, 0, 255)
        cv2.putText(frame, "ALIGNED" if result.success else "MISALIGNED",
                    (10, 110), cv2.FONT_HERSHEY_SIMPLEX, 1, color, 2)
    
    cv2.imshow('Alignment', frame)
    
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()
```

---

## Performance Characteristics

### Computational Complexity

| Method | Time Complexity | Typical Time (720p) |
|--------|----------------|---------------------|
| Template Matching | O(N × M × S × R) | 500-2000 ms |
| ECC Alignment | O(I × N × M) | 50-200 ms |
| Region Calibration | O(F + M × log(F)) | 100-300 ms |
| Hybrid | O(ECC + TM) | 550-2200 ms |

Where:
- N, M = image dimensions
- S = number of scales (5)
- R = number of rotations (91)
- I = ECC iterations (~20-50)
- F = number of features (~500)

### Memory Usage

| Component | Memory Usage |
|-----------|--------------|
| Master Template (720p) | ~2-5 MB |
| SIFT Descriptors (500 features) | ~250 KB |
| Live Image Buffer (720p) | ~1-3 MB |
| Total per Template | ~3-8 MB |

### Accuracy Benchmarks

Based on controlled testing:

| Metric | Region Calibration | ECC | Hybrid |
|--------|-------------------|-----|--------|
| Position Accuracy | ±0.5 px | ±0.2 px | ±0.3 px |
| Rotation Accuracy | ±0.2° | ±0.15° | ±0.18° |
| Scale Accuracy | ±0.5% | N/A (always 1.0) | ±0.5% |
| Repeatability | 98% | 99% | 98.5% |

### Failure Modes

| Failure Mode | Probability | Mitigation |
|--------------|-------------|------------|
| Insufficient features | 5-10% | Increase contrast, better lighting |
| Extreme rotation (>60°) | 20-30% | Use Template Matching first |
| Motion blur | 15-25% | Reduce exposure, increase frame rate |
| Occlusion (>50%) | 60-80% | Multi-region calibration |
| Extreme lighting change | 10-20% | Use lighting-invariant features |

---

## Troubleshooting

### Common Issues

#### 1. Low Percent Match Despite Good Visual Alignment

**Symptoms:**
- Visual alignment looks good
- Percent match is 70-85% instead of expected 95%+

**Possible Causes:**
- Lighting changed significantly (check `lighting_offset` values)
- Low feature match ratio (check `keypoints_matched`)
- Calibration region near edge (boundary quality = 0.5)
- Using linear decay with tight tolerances

**Solutions:**
```python
# Check lighting offset
print(result.lighting_offset)

# Adjust lighting weight
config["alignment_quality"]["lighting_weight"] = 0.03  # Reduce from 0.07

# Use exponential decay
config["alignment_quality"]["use_exponential_decay"] = True

# Loosen tolerances
config["alignment_quality"]["position_sigma_pixels"] = 75.0
config["alignment_quality"]["rotation_sigma_degrees"] = 15.0
```

#### 2. ECC Fails with Large Rotations

**Symptoms:**
- ECC returns low correlation (<0.3)
- Rotation estimate is wildly incorrect

**Cause:**
- ECC struggles with rotations >60°

**Solution:**
```python
# Use Hybrid method (tries Template Matching first)
result = detector.detect_alignment(
    image=live_image,
    template_id='part_001',
    method=AlignmentMethod.HYBRID
)

# Or use Template Matching alone for initial rough alignment
```

#### 3. Percent Match Not 100% at Calibration

**Symptoms:**
- Immediately after calibration, percent match is 95-98%

**Cause:**
- Feature matching variability (RANSAC is stochastic)
- Lighting quality not perfect (sensor noise)
- Boundary penalty if near edge

**Solutions:**
- See `FUTURE_WORK.md` for calibration baseline normalization
- Reduce lighting weight
- Accept 95-98% as normal

#### 4. Feature Matching Fails

**Symptoms:**
- `keypoints_matched` is very low (<10)
- Alignment fails consistently

**Possible Causes:**
- Calibration region has low texture (smooth surface)
- Blur or poor focus
- Extreme lighting change

**Solutions:**
```python
# Check number of features detected
kp, desc = detector.sift_detector.detectAndCompute(image, None)
print(f"Features detected: {len(kp)}")

# If <50 features:
# - Improve lighting
# - Choose region with more texture
# - Reduce contrast_threshold for SIFT
config["sift"]["contrast_threshold"] = 0.01  # More sensitive
```

#### 5. Jittery Movement Instructions

**Symptoms:**
- Instructions oscillate between positive/negative
- Unstable visual feedback

**Solution:**
```python
# Implement temporal filtering (not built-in)
from collections import deque

# Maintain rolling average
history = deque(maxlen=5)
history.append(result.position_offset)
smoothed_offset = np.mean(history, axis=0)

# Or use exponential moving average
alpha = 0.3  # Smoothing factor
smoothed_offset = alpha * result.position_offset + (1 - alpha) * previous_offset
```

---

## References

### Related Documents
- `PERCENT_MATCH_EQUATION_FINAL.md` - Detailed quality metric equations
- `FUTURE_WORK.md` - Planned improvements and enhancements
- `backend/alignment_algorithm.py` - Full implementation

### Academic References
1. **ECC Algorithm**: Evangelidis, G. D., & Psarakis, E. Z. (2008). "Parametric Image Alignment Using Enhanced Correlation Coefficient Maximization". IEEE TPAMI.

2. **SIFT**: Lowe, D. G. (2004). "Distinctive Image Features from Scale-Invariant Keypoints". IJCV.

3. **ORB**: Rublee, E., et al. (2011). "ORB: An efficient alternative to SIFT or SURF". ICCV.

4. **RANSAC**: Fischler, M. A., & Bolles, R. C. (1981). "Random Sample Consensus". Communications of the ACM.

### OpenCV Documentation
- Template Matching: https://docs.opencv.org/4.x/d4/dc6/tutorial_py_template_matching.html
- Feature Detection: https://docs.opencv.org/4.x/db/d27/tutorial_py_table_of_contents_feature2d.html
- ECC Image Alignment: https://docs.opencv.org/4.x/dc/d6b/group__video__track.html

---

## Appendix

### Glossary

| Term | Definition |
|------|------------|
| **Calibration** | Process of defining a master template with reference points |
| **Homography** | 3×3 transformation matrix for perspective warps |
| **Inlier** | Feature match that fits the geometric model (RANSAC) |
| **Keypoint** | Distinctive feature location in an image |
| **Percent Match** | 0-100 score indicating alignment quality |
| **ROI** | Region of Interest (calibration region) |
| **Sigma (σ)** | Standard deviation parameter for exponential decay |
| **Warp Matrix** | 2×3 or 3×3 matrix describing image transformation |

### Mathematical Notation

| Symbol | Meaning |
|--------|---------|
| `θ` | Rotation angle |
| `σ` | Standard deviation (sigma) |
| `(x, y)` | Position offset in pixels |
| `s` | Scale factor |
| `H` | Homography matrix |
| `Q` | Quality score (0-1) |

---

**Document End**

