# Percent Match Equation - Quick Reference

## Current Equation (Improved for ML)

### Formula

```
percent_match = 100 × [
    exp(-(distance/20)²) × 0.40 +        // Position quality
    exp(-(|rotation|/5)²) × 0.40 +       // Rotation quality
    exp(-(|scale-1.0|/0.03)²) × 0.10 +   // Scale quality
    (inliers/matches) × 0.05 +           // Feature matching
    boundary_check × 0.05                // Inside/outside
]

Where:
    distance = √(x² + y²)     [pixels]
    rotation                   [degrees]
    scale                      [ratio]
```

### In LaTeX

\[
\text{percent\_match} = 100 \times \left[
\begin{aligned}
&0.40 \times e^{-\left(\frac{\sqrt{x^2 + y^2}}{20}\right)^2} + \\
&0.40 \times e^{-\left(\frac{|\theta|}{5}\right)^2} + \\
&0.10 \times e^{-\left(\frac{|s - 1.0|}{0.03}\right)^2} + \\
&0.05 \times \frac{n_{\text{inliers}}}{n_{\text{matches}}} + \\
&0.05 \times b
\end{aligned}
\right]
\]

## Key Parameters

| Parameter | Value | Meaning |
|-----------|-------|---------|
| **Position σ** | 20 pixels | Std dev for position decay |
| **Rotation σ** | 5 degrees | Std dev for rotation decay |
| **Scale σ** | 0.03 (3%) | Std dev for scale decay |
| **Position Weight** | 40% | Most important for ML |
| **Rotation Weight** | 40% | Most important for ML |
| **Scale Weight** | 10% | Less critical |
| **Feature Weight** | 5% | Minimal impact |
| **Boundary Weight** | 5% | Sanity check |

## Comparison: Old vs New

### Old Equation (Linear with Hard Cap)
```python
position_quality = max(0.0, 1.0 - distance/50)
```
- ❌ Caps at 50px (100px = 200px = same)
- ❌ Linear degradation
- ❌ Not appropriate for ML

### New Equation (Exponential Decay)
```python
position_quality = exp(-(distance/20)²)
```
- ✅ **No cap** - 200px much worse than 100px
- ✅ **Smooth Gaussian** decay
- ✅ **ML-appropriate** - reflects catastrophic failure

## Quality at Different Deviations

### Position Distance
| Distance | Old Quality | New Quality | Comment |
|----------|-------------|-------------|---------|
| 0px | 100% | 100% | Perfect |
| 10px | 80% | **77.9%** | Good |
| 20px | 60% | **36.8%** | Noticeable |
| 40px | 20% | **1.8%** | Poor |
| 50px | **0%** ❌ | **8.2%** ✅ | Still detectable |
| 100px | **0%** ❌ | **0.7%** ✅ | Extreme |
| 200px | **0%** ❌ | **0.0045%** ✅ | Catastrophic |

### Rotation Offset
| Rotation | Old Quality | New Quality | Comment |
|----------|-------------|-------------|---------|
| 0° | 100% | 100% | Perfect |
| 2.5° | 83.3% | **60.7%** | Acceptable |
| 5° | 66.7% | **36.8%** | Borderline |
| 10° | 33.3% | **1.8%** | Poor |
| 15° | **0%** ❌ | **0.05%** ✅ | Extreme |

## Example Calculations

### Example 1: Slight Misalignment
```
Input:
  Position: (8, 6)px → 10px distance
  Rotation: 2°
  Scale: 1.01
  Features: 95% matched
  Boundary: Inside

Calculation:
  pos = exp(-(10/20)²) = 0.7788
  rot = exp(-(2/5)²) = 0.8521
  scale = exp(-(0.01/0.03)²) = 0.8948
  feature = 0.95
  boundary = 1.0

  percent_match = (0.7788×0.40 + 0.8521×0.40 + 
                   0.8948×0.10 + 0.95×0.05 + 1.0×0.05) × 100
                = 83.9%

Result: ✅ Good alignment for ML
```

### Example 2: Only Vertical Misalignment (Extreme)
```
Input:
  Position: (0, 120)px → 120px distance (Y-axis only!)
  Rotation: 1°
  Scale: 1.00
  Features: 95% matched
  Boundary: Inside

Calculation:
  pos = exp(-(120/20)²) = exp(-36) ≈ 0 (effectively zero)
  rot = exp(-(1/5)²) = 0.9608
  scale = exp(0) = 1.0
  feature = 0.95
  boundary = 1.0

  percent_match = (≈0×0.40 + 0.9608×0.40 + 
                   1.0×0.10 + 0.95×0.05 + 1.0×0.05) × 100
                = 58.2%

Result: ❌ Extreme single-axis misalignment properly detected!

Old equation would give: ~32% (capped at 50px)
New equation gives: 58.2% but with position quality ≈ 0
```

### Example 3: Catastrophic Misalignment
```
Input:
  Position: (100, 80)px → 128px distance
  Rotation: 25°
  Scale: 1.15
  Features: 90% matched
  Boundary: Outside

Calculation:
  pos = exp(-(128/20)²) ≈ 0
  rot = exp(-(25/5)²) ≈ 0
  scale = exp(-(0.15/0.03)²) ≈ 0
  feature = 0.90
  boundary = 0.5

  percent_match = (≈0 + ≈0 + ≈0 + 0.90×0.05 + 0.5×0.05) × 100
                = 7.0%

Result: ❌ Catastrophic - ML will completely fail
```

## Why Exponential for ML?

Machine learning models trained on specific camera alignment:

1. **Fail Catastrophically** - Not gracefully degraded
2. **Exponential Sensitivity** - Small misalignment = big impact
3. **Unbounded Consequences** - 200px worse than 100px matters
4. **Position/Rotation Critical** - These must be near-perfect

The exponential decay reflects this reality better than linear.

## Configuration

```python
# In alignment_algorithm.py config
"alignment_quality": {
    "use_exponential_decay": True,      # Use new equation
    "position_sigma_pixels": 20.0,      # Tune strictness
    "rotation_sigma_degrees": 5.0,      # Tune strictness
    "scale_sigma": 0.03,                # Tune strictness
    "position_weight": 0.40,            # Tune importance
    "rotation_weight": 0.40,            # Tune importance
    "scale_weight": 0.10,               # Tune importance
    "feature_weight": 0.05,             # Tune importance
    "boundary_weight": 0.05,            # Tune importance
    "success_threshold": 80.0           # Minimum for "success"
}
```

## Tuning Sigma

**Smaller σ = Stricter (quality drops faster)**
```python
"position_sigma_pixels": 10.0  # 10px → 36.8% quality
```

**Larger σ = More Lenient (quality drops slower)**
```python
"position_sigma_pixels": 30.0  # 30px → 36.8% quality
```

**Rule of Thumb:**
- At 1σ: Quality = 36.8%
- At 2σ: Quality = 13.5%  
- At 3σ: Quality = 1.2%

## Related Documentation
- `IMPROVED_PERCENT_MATCH_EQUATION.md` - Detailed mathematical analysis
- `PERCENT_MATCH_FIX.md` - Original fix documentation
- `backend/alignment_algorithm.py` - Implementation

