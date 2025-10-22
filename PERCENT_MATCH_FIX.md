# Percent Match Calculation Fix

## Problem

The `percent_match` value was showing **90%+ even when the camera was clearly misaligned**.

### Root Cause

The original calculation was based solely on **RANSAC inlier ratio**:
```python
# OLD (BROKEN)
match_ratio = inliers / len(good_matches)
percent_match = match_ratio * 100.0
```

This measured "what percentage of feature matches are geometrically consistent" - NOT "how well aligned is the camera".

**Result:** Even with major misalignment (position off by 100px, rotated 20°), if the features matched well, it would show 95%.

## Solution

`percent_match` now represents **actual alignment quality** based on:

### 1. Position Quality (35% weight)
- Measures: Distance from calibrated position
- Threshold: 50 pixels → 0% quality
- Formula: `1 - (distance / 50px)`

### 2. Rotation Quality (35% weight)
- Measures: Absolute rotation offset
- Threshold: 15 degrees → 0% quality
- Formula: `1 - (|rotation| / 15°)`

### 3. Scale Quality (15% weight)
- Measures: Deviation from scale = 1.0
- Threshold: 10% (0.1) → 0% quality
- Formula: `1 - (|scale - 1.0| / 0.1)`

### 4. Feature Match Quality (10% weight)
- Measures: RANSAC inlier ratio
- Range: 0.0 to 1.0

### 5. Boundary Quality (5% weight)
- Penalty if region is outside image bounds
- Inside: 1.0, Outside: 0.5

### Combined Formula

```python
alignment_quality = (
    position_quality × 0.35 +
    rotation_quality × 0.35 +
    scale_quality × 0.15 +
    feature_quality × 0.10 +
    boundary_quality × 0.05
)

percent_match = alignment_quality × 100
```

## Configuration

All thresholds and weights are now configurable in `alignment_algorithm.py`:

```python
"alignment_quality": {
    "max_position_deviation_pixels": 50.0,   # Max position offset for 0% quality
    "max_rotation_deviation_degrees": 15.0,  # Max rotation offset for 0% quality
    "max_scale_deviation": 0.1,              # Max scale deviation for 0% quality (10%)
    "position_weight": 0.35,                 # Weight for position quality
    "rotation_weight": 0.35,                 # Weight for rotation quality
    "scale_weight": 0.15,                    # Weight for scale quality
    "feature_weight": 0.10,                  # Weight for feature matching
    "boundary_weight": 0.05,                 # Weight for boundary check
    "success_threshold": 70.0                # Minimum percent_match for success
}
```

## Examples

### Example 1: Perfect Alignment
```
Position: 0px offset     → quality = 1.00
Rotation: 0°             → quality = 1.00
Scale: 1.00              → quality = 1.00
Features: 95% inliers    → quality = 0.95
Boundary: inside         → quality = 1.00

Percent Match = (1.0×0.35 + 1.0×0.35 + 1.0×0.15 + 0.95×0.10 + 1.0×0.05) × 100
              = 0.995 × 100 = 99.5%
```
✅ **Correct!** Near-perfect alignment shows ~100%

### Example 2: Moderate Misalignment
```
Position: 25px offset    → quality = 0.50  (25/50)
Rotation: 7.5°           → quality = 0.50  (7.5/15)
Scale: 1.05              → quality = 0.50  (0.05/0.1)
Features: 90% inliers    → quality = 0.90
Boundary: inside         → quality = 1.00

Percent Match = (0.5×0.35 + 0.5×0.35 + 0.5×0.15 + 0.9×0.10 + 1.0×0.05) × 100
              = 0.565 × 100 = 56.5%
```
✅ **Correct!** Moderate misalignment shows ~57%

### Example 3: Major Misalignment
```
Position: 80px offset    → quality = 0.00  (capped at 50px)
Rotation: 20°            → quality = 0.00  (capped at 15°)
Scale: 1.15              → quality = 0.00  (capped at 0.1)
Features: 95% inliers    → quality = 0.95
Boundary: inside         → quality = 1.00

Percent Match = (0.0×0.35 + 0.0×0.35 + 0.0×0.15 + 0.95×0.10 + 1.0×0.05) × 100
              = 0.145 × 100 = 14.5%
```
✅ **Correct!** Major misalignment shows ~15% even with good features

### Example 4: OLD BEHAVIOR (BROKEN)
```
Position: 100px offset
Rotation: 25°
Features: 95% inliers

OLD: percent_match = 95%  ❌ WRONG!
NEW: percent_match = 9.5% ✅ CORRECT!
```

## Success Criteria

- **Before:** `success = (feature_match_ratio >= 0.3)` → always true if features match
- **After:** `success = (percent_match >= 70.0)` → requires actual alignment

## Tuning Guidelines

### Stricter Alignment Requirements
```python
"max_position_deviation_pixels": 25.0,   # Stricter (was 50)
"max_rotation_deviation_degrees": 10.0,  # Stricter (was 15)
"success_threshold": 80.0                 # Higher bar (was 70)
```

### Looser Alignment Requirements
```python
"max_position_deviation_pixels": 100.0,  # More lenient
"max_rotation_deviation_degrees": 30.0,  # More lenient
"success_threshold": 60.0                 # Lower bar
```

### Prioritize Position Over Rotation
```python
"position_weight": 0.50,  # Increased from 0.35
"rotation_weight": 0.20,  # Decreased from 0.35
```

## Logging

The algorithm now logs detailed quality breakdown:
```
Quality breakdown: pos=0.85, rot=0.92, scale=0.98, features=0.95, boundary=1.00 → match=91.3%
```

This helps debug why a particular percent_match value was calculated.

## Impact

- ✅ **Realistic percent_match values** that reflect actual alignment
- ✅ **Better user feedback** - users can see when camera needs adjustment
- ✅ **Configurable thresholds** - can tune for different use cases
- ✅ **Detailed logging** - easier to debug alignment issues
- ✅ **Position and rotation weighted heavily** - what matters most for alignment

## Related Files

- `backend/alignment_algorithm.py` - Implementation
- `PERCENT_MATCH_FIX.md` - This documentation

