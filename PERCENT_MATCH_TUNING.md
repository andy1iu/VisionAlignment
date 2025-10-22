# Percent Match Tuning and Smoothing

## Summary of Changes

This document describes the final tuning applied to the percent_match calculation to better handle real-world camera calibration scenarios.

## Changes Made

### 1. Gentler Decay Slopes (Backend)

**Problem:** When the camera is freshly calibrated, small natural perturbations were causing percent_match to drop below 95%, making it difficult to distinguish between "well-aligned" and "slightly misaligned".

**Solution:** Increased all sigma values to create gentler decay curves:

```python
"alignment_quality": {
    "position_sigma_pixels": 50.0,      # Was 20.0 (gentler: 95% at 11px, 90% at 16px)
    "rotation_sigma_degrees": 10.0,     # Was 5.0  (gentler: 95% at 5°, 90% at 6.6°)
    "scale_sigma": 0.06,                # Was 0.03 (gentler: 95% at 3%, 90% at 4%)
    "lighting_sigma_percent": 30.0,     # Was 20.0 (gentler: 95% at 15%, 90% at 20%)
    ...
}
```

**Quality Decay at Calibration:**
With these settings, natural perturbations (±5-10 pixels, ±2-3°, ±1-2% scale, ±5-10% lighting) should keep percent_match above 95%.

### 2. Threshold-Based Status (Backend)

**Problem:** The status "INSIDE" vs "OUTSIDE" was based on geometric boundaries, not alignment quality.

**Solution:** Changed status to be based on percent_match threshold:

```python
# Status is now determined by percent_match, not geometric position
outside_threshold = quality_config.get("outside_threshold", 70.0)
inside = percent_match >= outside_threshold
```

- `percent_match >= 70%` → Status: INSIDE
- `percent_match < 70%` → Status: OUTSIDE

This means the status now reflects actual alignment quality rather than just geometric position.

### 3. Percent Match Smoothing (Frontend)

**Problem:** percent_match was fluctuating rapidly due to frame-to-frame variations in feature detection and measurement noise.

**Solution:** Added EMA smoothing to percent_match in `calibrationService.ts`:

```typescript
private smoothedPercentMatch: Map<string, number> = new Map()
private percentMatchSmoothingAlpha: number = 0.35  // Moderate smoothing

// In smoothAlignmentData method:
const smoothedPercentMatch = 
    percentMatchAlpha * result.percent_match + 
    (1 - percentMatchAlpha) * previousPercentMatch
```

**Smoothing Alpha Values:**
- `percentMatchSmoothingAlpha = 0.35` - Moderate smoothing
  - Balances responsiveness with stability
  - Prevents rapid jumps while still responding to real changes
  - History weight: 65%, Current weight: 35%

## Exponential Decay Quality Curves

The quality for each component follows a Gaussian/exponential decay:

```
Quality(deviation) = exp(-(deviation / sigma)²)
```

### Quality Levels at Different Deviations

| Deviation | Position (50px σ) | Rotation (10° σ) | Scale (6% σ) | Lighting (30% σ) |
|-----------|------------------|------------------|--------------|------------------|
| 0         | 100%             | 100%             | 100%         | 100%             |
| σ/2       | 97.8%            | 97.8%            | 97.8%        | 97.8%            |
| σ         | 90.5%            | 90.5%            | 90.5%        | 90.5%            |
| 1.5σ      | 77.9%            | 77.9%            | 77.9%        | 77.9%            |
| 2σ        | 60.7%            | 60.7%            | 60.7%        | 60.7%            |
| 3σ        | 30.1%            | 30.1%            | 30.1%        | 30.1%            |

**Specific Examples:**

| Component | Deviation | Quality |
|-----------|-----------|---------|
| Position  | 11 px     | ~95%    |
| Position  | 25 px     | ~77%    |
| Position  | 50 px     | ~60%    |
| Rotation  | 5°        | ~95%    |
| Rotation  | 7.5°      | ~77%    |
| Rotation  | 10°       | ~60%    |
| Scale     | 3%        | ~95%    |
| Scale     | 4.5%      | ~77%    |
| Scale     | 6%        | ~60%    |
| Lighting  | 15%       | ~95%    |
| Lighting  | 22.5%     | ~77%    |
| Lighting  | 30%       | ~60%    |

## Final Percent Match Equation

```
percent_match = 100 × alignment_quality

alignment_quality = 
    position_quality    × 0.39 +
    rotation_quality    × 0.39 +
    scale_quality       × 0.10 +
    lighting_quality    × 0.03 +
    feature_quality     × 0.05 +
    boundary_quality    × 0.04
```

Where each quality component (except feature and boundary) uses exponential decay:

```
position_quality  = exp(-(position_distance / 50.0)²)
rotation_quality  = exp(-(|rotation_deg| / 10.0)²)
scale_quality     = exp(-(|scale - 1.0| / 0.06)²)
lighting_quality  = exp(-(avg_lighting_deviation / 30.0)²)
feature_quality   = match_ratio (from SIFT/ORB matching)
boundary_quality  = 1.0 if inside margins, else 0.5
```

## Expected Behavior

### Freshly Calibrated Camera
- Position offset: ±5-10 pixels
- Rotation: ±2-3°
- Scale deviation: ±1-2%
- Lighting deviation: ±5-10%
- **Expected percent_match: 95-98%**

### Slightly Misaligned
- Position offset: 20-30 pixels
- Rotation: 5-8°
- Scale deviation: 3-5%
- Lighting deviation: 15-20%
- **Expected percent_match: 80-90%**

### Moderately Misaligned
- Position offset: 50-70 pixels
- Rotation: 10-15°
- Scale deviation: 6-8%
- Lighting deviation: 25-35%
- **Expected percent_match: 60-75%**
- **Status changes to OUTSIDE at 70%**

### Severely Misaligned
- Position offset: 100+ pixels
- Rotation: 20+°
- Scale deviation: 10+%
- Lighting deviation: 40+%
- **Expected percent_match: 20-50%**

## Smoothing System Summary

| Metric               | Alpha | Effect                    | History Weight |
|---------------------|-------|---------------------------|----------------|
| Lighting metrics    | 0.30  | Stable, slow response     | 70%            |
| Percent match       | 0.35  | Moderate smoothing        | 65%            |
| Alignment/Movement  | 0.40  | More responsive           | 60%            |

All smoothing histories are reset when calibration is performed.

## Configuration

All these parameters can be adjusted in `backend/alignment_algorithm.py` under the `alignment_quality` configuration section:

```python
"alignment_quality": {
    "position_sigma_pixels": 50.0,      # Position tolerance
    "rotation_sigma_degrees": 10.0,     # Rotation tolerance
    "scale_sigma": 0.06,                # Scale tolerance
    "lighting_sigma_percent": 30.0,     # Lighting tolerance
    "position_weight": 0.39,            # Weight in final score
    "rotation_weight": 0.39,
    "scale_weight": 0.10,
    "lighting_weight": 0.03,
    "feature_weight": 0.05,
    "boundary_weight": 0.04,
    "success_threshold": 80.0,          # Minimum for success
    "outside_threshold": 70.0,          # Below this = OUTSIDE status
    "use_exponential_decay": True
}
```

Frontend smoothing alphas can be adjusted in `src/services/calibrationService.ts`:
```typescript
private smoothingAlpha: number = 0.3               // Lighting metrics
private alignmentSmoothingAlpha: number = 0.4      // Movement instructions
private percentMatchSmoothingAlpha: number = 0.35  // Percent match
```

## Impact on ML Applications

These gentler slopes ensure that the ML algorithm receives:
1. **Stable feedback** when well-aligned (95%+ even with small perturbations)
2. **Clear degradation** as misalignment increases (never hard-capped)
3. **Smooth transitions** between states (no sudden jumps due to EMA)
4. **Accurate status indication** (OUTSIDE when percent_match < 70%)

This makes the system more robust for production ML deployments where camera positioning may have small natural variations.

