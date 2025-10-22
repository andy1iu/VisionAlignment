# Improved Percent Match Equation for ML Applications

## Problem with Original Equation

The original equation used **hard caps** with linear degradation:

```python
# OLD EQUATION (PROBLEMATIC)
position_quality = max(0.0, 1.0 - min(1.0, distance / 50px))
```

**Issues:**
1. ❌ **Hard cap at 50px** - 100px misalignment = same as 500px (both = 0%)
2. ❌ **Linear degradation** - doesn't reflect exponential severity of misalignment
3. ❌ **Not ML-appropriate** - ML models fail catastrophically with misalignment
4. ❌ **Single-axis ignored** - extreme vertical misalignment still capped at 0%

## New Equation: Gaussian/Exponential Decay

### Mathematical Form

```
Quality = exp(-(deviation / σ)²)
```

Where:
- `deviation` = actual misalignment value
- `σ` (sigma) = standard deviation parameter
- Quality ∈ (0, 1] - **never reaches absolute zero**

### Full Percent Match Formula

```
percent_match = 100 × [
    exp(-(d/σ_pos)²)    × 0.40 +    // Position quality (40%)
    exp(-(θ/σ_rot)²)    × 0.40 +    // Rotation quality (40%)
    exp(-(Δs/σ_scale)²) × 0.10 +    // Scale quality (10%)
    (inliers/matches)   × 0.05 +    // Feature matching (5%)
    boundary            × 0.05      // Boundary check (5%)
]

Where:
    d = √(x² + y²)              // Position distance
    θ = |rotation|              // Absolute rotation
    Δs = |scale - 1.0|          // Scale deviation
    σ_pos = 20.0 pixels         // Position sigma
    σ_rot = 5.0 degrees         // Rotation sigma
    σ_scale = 0.03 (3%)         // Scale sigma
```

## Key Improvements

### 1. No Hard Caps - Unbounded Degradation

**Old Behavior:**
```
50px  → 0% quality
100px → 0% quality  ❌ Same as 50px!
200px → 0% quality  ❌ Same as 50px!
```

**New Behavior:**
```
50px  → 8.2% quality
100px → 0.7% quality  ✅ Much worse!
200px → 0.0045% quality  ✅ Catastrophically worse!
```

### 2. Smooth Gaussian Decay

The quality degrades smoothly following a bell curve (Gaussian distribution):

```
Distance (px) | Old Quality | New Quality | Difference
--------------|-------------|-------------|------------
0             | 100.0%      | 100.0%      | Same
5             | 90.0%       | 93.9%       | Slightly better
10            | 80.0%       | 77.9%       | Good alignment
20 (1σ)       | 60.0%       | 36.8%       | Noticeable drop
40 (2σ)       | 20.0%       | 1.8%        | Major issue
50            | 0.0% ❌     | 8.2% ✅     | Still detectable
100           | 0.0% ❌     | 0.7% ✅     | Extreme misalignment
200           | 0.0% ❌     | 0.0045% ✅  | Catastrophic
```

### 3. ML-Appropriate Weighting

Position and rotation matter **much more** for ML models:

| Component | Old Weight | New Weight | Rationale |
|-----------|------------|------------|-----------|
| **Position** | 35% | **40%** | Critical for ML - main alignment factor |
| **Rotation** | 35% | **40%** | Critical for ML - orientation matters |
| **Scale** | 15% | **10%** | Less critical - ML can handle some scale variation |
| **Features** | 10% | **5%** | Not directly relevant to ML performance |
| **Boundary** | 5% | **5%** | Unchanged - sanity check |

### 4. Single-Axis Extreme Misalignment

**Scenario:** Only vertical (Y) offset is misaligned by 80px

**Old Equation:**
```
position_distance = 80px
position_quality = max(0.0, 1 - 80/50) = 0.0%
percent_match = 0.0×0.35 + ... = low
```
❌ **Capped at 0%, no distinction beyond 50px**

**New Equation:**
```
position_distance = 80px
position_quality = exp(-(80/20)²) = exp(-16) = 0.000011%
percent_match = 0.000011×0.40 + ... = extremely low
```
✅ **Still penalized heavily, 200px would be even worse**

## Configuration

All parameters are tunable in `alignment_algorithm.py`:

```python
"alignment_quality": {
    # Gaussian decay parameters (sigma values)
    "position_sigma_pixels": 20.0,        # ~10px = 90% quality
    "rotation_sigma_degrees": 5.0,        # ~2.5° = 90% quality  
    "scale_sigma": 0.03,                  # ~1.5% = 90% quality
    
    # Weights (must sum to 1.0)
    "position_weight": 0.40,              # Position is critical
    "rotation_weight": 0.40,              # Rotation is critical
    "scale_weight": 0.10,                 # Scale less critical
    "feature_weight": 0.05,               # Features matter less
    "boundary_weight": 0.05,              # Sanity check
    
    "success_threshold": 80.0,            # Stricter for ML (was 70%)
    "use_exponential_decay": True         # Enable new equation
}
```

## Understanding Sigma (σ)

Sigma controls how quickly quality degrades:

**Position Sigma = 20 pixels:**
- 1σ (20px) → 36.8% quality
- 2σ (40px) → 13.5% quality
- 3σ (60px) → 1.2% quality

**Rotation Sigma = 5 degrees:**
- 1σ (5°) → 36.8% quality
- 2σ (10°) → 13.5% quality
- 3σ (15°) → 1.2% quality

**Rule of Thumb:**
- **Smaller σ = Stricter** (quality drops faster)
- **Larger σ = More Lenient** (quality drops slower)

## Example Calculations

### Example 1: Slight Misalignment (Good for ML)
```
Position: (8, 6)px → distance = 10px
Rotation: 2°
Scale: 1.01

position_quality = exp(-(10/20)²) = exp(-0.25) = 0.7788
rotation_quality = exp(-(2/5)²) = exp(-0.16) = 0.8521
scale_quality = exp(-(0.01/0.03)²) = exp(-0.111) = 0.8948

percent_match = (0.7788×0.40 + 0.8521×0.40 + 0.8948×0.10 + 0.95×0.05 + 1.0×0.05) × 100
              = (0.3115 + 0.3408 + 0.0895 + 0.0475 + 0.05) × 100
              = 0.8393 × 100
              = 83.9%
```
✅ **Good alignment - suitable for ML**

### Example 2: Moderate Misalignment (Borderline)
```
Position: (25, 30)px → distance = 39px
Rotation: 8°
Scale: 1.05

position_quality = exp(-(39/20)²) = exp(-3.8) = 0.0224
rotation_quality = exp(-(8/5)²) = exp(-2.56) = 0.0773
scale_quality = exp(-(0.05/0.03)²) = exp(-2.78) = 0.0621

percent_match = (0.0224×0.40 + 0.0773×0.40 + 0.0621×0.10 + 0.90×0.05 + 1.0×0.05) × 100
              = (0.0090 + 0.0309 + 0.0062 + 0.045 + 0.05) × 100
              = 0.1411 × 100
              = 14.1%
```
❌ **Poor alignment - NOT suitable for ML**

### Example 3: Extreme Single-Axis Misalignment
```
Position: (0, 120)px → distance = 120px (only Y-axis)
Rotation: 1°
Scale: 1.00

position_quality = exp(-(120/20)²) = exp(-36) = 2.3×10⁻¹⁶
rotation_quality = exp(-(1/5)²) = exp(-0.04) = 0.9608
scale_quality = exp(-(0/0.03)²) = 1.0

percent_match = (2.3×10⁻¹⁶×0.40 + 0.9608×0.40 + 1.0×0.10 + 0.95×0.05 + 1.0×0.05) × 100
              = (≈0 + 0.3843 + 0.10 + 0.0475 + 0.05) × 100
              = 0.5818 × 100
              = 58.2%
```
✅ **Extreme vertical misalignment detected!**
- Old equation would give ~32% (capped position at 0%)
- New equation properly shows severity through exponential decay

### Example 4: Catastrophic Misalignment
```
Position: (100, 80)px → distance = 128px
Rotation: 25°
Scale: 1.15

position_quality = exp(-(128/20)²) = exp(-40.96) ≈ 0
rotation_quality = exp(-(25/5)²) = exp(-25) ≈ 0
scale_quality = exp(-(0.15/0.03)²) = exp(-25) ≈ 0

percent_match ≈ 0% + feature_matching + boundary
              ≈ 5-10%
```
❌ **Catastrophic misalignment - ML will fail completely**

## Tuning for Your Use Case

### Stricter Requirements (High-Precision ML)
```python
"position_sigma_pixels": 10.0,      # Tighter tolerance
"rotation_sigma_degrees": 3.0,      # Tighter tolerance
"success_threshold": 90.0           # Higher bar
```

### More Lenient (Robust ML Model)
```python
"position_sigma_pixels": 30.0,      # More forgiving
"rotation_sigma_degrees": 8.0,      # More forgiving
"success_threshold": 70.0           # Lower bar
```

### Prioritize Position Over Rotation
```python
"position_weight": 0.50,            # Even more important
"rotation_weight": 0.30,            # Less important
"scale_weight": 0.10,
"feature_weight": 0.05,
"boundary_weight": 0.05
```

## Benefits for ML Applications

1. ✅ **Unbounded Penalty** - Extreme misalignment always detectable
2. ✅ **Smooth Degradation** - No discontinuities or hard caps
3. ✅ **Appropriate Weighting** - Position/rotation critical for ML
4. ✅ **Single-Axis Sensitivity** - Even one axis extremely off = detected
5. ✅ **Configurable** - Tune sigma for your ML model's sensitivity
6. ✅ **Physically Meaningful** - Sigma represents "acceptable deviation"
7. ✅ **Never Zero** - Can always distinguish worse from bad

## Mathematical Properties

### Gaussian Function Properties
- **At 0**: Quality = 100% (perfect alignment)
- **At ±1σ**: Quality = 36.8% (~1/e)
- **At ±2σ**: Quality = 13.5% (~1/e²)
- **At ±3σ**: Quality = 1.2% (very poor)
- **As x→∞**: Quality → 0 (but never exactly 0)

### Derivative (Sensitivity)
```
dQ/dx = -(2x/σ²) × exp(-(x/σ)²)
```
The sensitivity is highest near perfect alignment and decreases exponentially.

## Related Files
- `backend/alignment_algorithm.py` - Implementation
- `PERCENT_MATCH_FIX.md` - Original fix documentation  
- `IMPROVED_PERCENT_MATCH_EQUATION.md` - This file (ML-optimized)

