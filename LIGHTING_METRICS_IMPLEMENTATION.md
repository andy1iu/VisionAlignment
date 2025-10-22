# Lighting Metrics Implementation

## Overview
Added a new "Lighting" section under Movement Instructions that displays real-time camera lighting quality metrics including brightness, contrast, focus, and sharpness.

## Changes Made

### 1. Backend Algorithm Enhancement (`backend/alignment_algorithm.py`)

#### Added Focus and Sharpness Calculations
Enhanced the `_calculate_image_quality()` method to include:

**Focus Metric:**
```python
# Focus: Laplacian variance (higher = better focus)
laplacian = cv2.Laplacian(gray_image, cv2.CV_64F)
focus = float(laplacian.var())
```
- Uses Laplacian operator to detect edges/focus
- Higher variance = sharper/better focused image
- Common focus measure in computer vision

**Sharpness Metric:**
```python
# Sharpness: Tenengrad variance (gradient magnitude)
sobelx = cv2.Sobel(gray_image, cv2.CV_64F, 1, 0, ksize=3)
sobely = cv2.Sobel(gray_image, cv2.CV_64F, 0, 1, ksize=3)
gradient_magnitude = np.sqrt(sobelx**2 + sobely**2)
sharpness = float(np.mean(gradient_magnitude))
```
- Uses Sobel gradient operators
- Measures edge sharpness/image clarity
- Higher gradient magnitude = sharper image

#### Updated Metrics Tracking
Modified `_calculate_lighting_offset()` to track all 6 metrics:
- brightness
- contrast
- clipping (existing)
- saturation (existing)
- **focus (new)**
- **sharpness (new)**

### 2. Frontend UI Update (`backend/templates/region_calibration.html`)

Added 4 new lighting metric displays under Movement Instructions section:

```html
<!-- Lighting Section -->
<div class="instruction-item" style="margin-top: 15px; padding-top: 15px; border-top: 2px solid #eee;">
  <span class="instruction-label" style="font-weight: bold; color: #667eea;">Brightness:</span>
  <span class="instruction-value" id="lightingBrightness">--</span>
</div>
<div class="instruction-item">
  <span class="instruction-label" style="font-weight: bold; color: #667eea;">Contrast:</span>
  <span class="instruction-value" id="lightingContrast">--</span>
</div>
<div class="instruction-item">
  <span class="instruction-label" style="font-weight: bold; color: #667eea;">Focus:</span>
  <span class="instruction-value" id="lightingFocus">--</span>
</div>
<div class="instruction-item">
  <span class="instruction-label" style="font-weight: bold; color: #667eea;">Sharpness:</span>
  <span class="instruction-value" id="lightingSharpness">--</span>
</div>
```

**Styling Features:**
- Visual separator (border-top) from movement instructions
- Bold purple labels matching UI theme (#667eea)
- Consistent spacing with existing instruction items

### 3. JavaScript Implementation (`backend/static/region_calibration.js`)

#### Added `updateLightingMetrics()` Function
```javascript
function updateLightingMetrics(lighting) {
  // For each metric: brightness, contrast, focus, sharpness
  // - Shows current value
  // - Shows percentage change from master
  // - Color-coded status indicator
  // - Directional arrow (↑↓•)
}
```

**Color Coding Logic:**
- 🟢 Green (`#2ecc71`): Good - minimal change from master
  - Brightness/Contrast: < 5%
  - Focus/Sharpness: < 10%
- 🟡 Yellow (`#f39c12`): Warning - moderate change
  - Brightness/Contrast: 5-15%
  - Focus/Sharpness: 10-25%
- 🔴 Red (`#e74c3c`): Critical - significant change
  - Brightness/Contrast: > 15%
  - Focus/Sharpness: > 25%

**Display Format:**
```
123.5 (+12.3%) ↑
^^^^^  ^^^^^^  ^
value  change  arrow
```

#### Integration
Called in `updateAlignmentDisplay()` after movement instructions:
```javascript
// Update directional indicators
updateDirectionalGuide(data.instructions);

// Update lighting metrics
updateLightingMetrics(data.lighting_offset);
```

## Metrics Explanation

### Brightness
- **What it measures:** Average pixel intensity (0-255)
- **Interpretation:** Overall lightness/darkness of image
- **Ideal:** Consistent with master template

### Contrast  
- **What it measures:** Standard deviation of pixel values
- **Interpretation:** Range between light and dark areas
- **Ideal:** Similar to master (good dynamic range)

### Focus
- **What it measures:** Laplacian variance (edge sharpness)
- **Interpretation:** How well-focused the image is
- **Ideal:** High value = sharp focus
- **Low value indicates:** Camera needs refocusing

### Sharpness
- **What it measures:** Gradient magnitude (Sobel operators)
- **Interpretation:** Overall edge definition and clarity
- **Ideal:** High value = crisp edges
- **Low value indicates:** Motion blur, poor lens quality, or dirt on lens

## Usage Example

After calibration, the Lighting section displays:
```
Movement Instructions:
  Move Right: 5.23 mm →
  Move Up: -2.10 mm ↑
  Rotate CCW: 1.50° ↺
  Move Closer: 0.00 mm •

Lighting:
  Brightness: 128.5 (+2.3%) ↑
  Contrast: 45.2 (-5.1%) ↓
  Focus: 1250.8 (-8.2%) ↓
  Sharpness: 35.6 (+3.1%) ↑
```

## Benefits

1. **Real-time Quality Monitoring:** Operators can see lighting issues immediately
2. **Proactive Adjustments:** Fix lighting before it affects alignment accuracy
3. **Consistent Conditions:** Maintain similar lighting to master template
4. **Focus Verification:** Ensure camera is properly focused
5. **Troubleshooting:** Identify camera/lens issues (dirt, damage, blur)

## Technical Notes

- All calculations done on grayscale images for efficiency
- Metrics are relative to master template (percentage change)
- Focus and sharpness use different algorithms for complementary insights
- Color coding provides at-a-glance status assessment
- Values update in real-time during continuous detection

## Future Enhancements

Potential improvements:
- Add threshold alerts for critical lighting changes
- Log lighting metrics over time for trend analysis
- Auto-adjust camera settings based on metrics
- Add histogram visualization
- Include ambient light sensor readings if available

