# Region Calibration Algorithm - Implementation Summary

## What Was Implemented

Based on your screenshots showing a 4-point calibration system with image quality metrics, I've implemented a complete **Region Calibration Alignment Algorithm** for camera misalignment detection.

## Algorithm Identification

From your images, the algorithm uses:

1. **4-Point Calibration Setup** (Image 1): User selects 4 corner points defining a region
2. **Real-time Tracking with Directional Guidance** (Image 2): System tracks region and shows movement direction when misaligned
3. **Image Quality Comparison** (Image 3): Compares brightness, clipping, contrast, and saturation between master and current images

**Core Technology**: 
- **Homography-based Perspective Transform** using **SIFT feature matching**
- **RANSAC** for robust estimation
- **Image quality metrics** using OpenCV statistical analysis

## Changes Made to `alignment_algorithm.py`

### 1. Added New Alignment Method
```python
class AlignmentMethod(Enum):
    TEMPLATE_MATCHING = "template_matching"
    HYBRID = "hybrid"
    ECC_ALIGNMENT = "ecc_alignment"
    REGION_CALIBRATION = "region_calibration"  # NEW
```

### 2. Extended AlignmentResult Dataclass
```python
@dataclass
class AlignmentResult:
    # ... existing fields ...
    lighting_offset: Optional[Dict[str, float]] = None  # NEW: Lighting metrics
```

The `lighting_offset` dictionary contains:
- `brightness`, `contrast`, `clipping`, `saturation` (percentage differences)
- `brightness_master`, `brightness_current`, etc. (actual values)
- `region_status`: "INSIDE" or "OUTSIDE" 
- `quality_score`: Overall quality (0-1)

### 3. Extended MasterTemplate Dataclass
```python
@dataclass
class MasterTemplate:
    # ... existing fields ...
    calibration_points: Optional[np.ndarray] = None  # NEW: 4 corner points
    calibration_roi: Optional[np.ndarray] = None     # NEW: Extracted ROI
```

### 4. New Public Method: `add_calibration_template()`
```python
def add_calibration_template(self, template_id: str, image: np.ndarray,
                              calibration_points: np.ndarray,
                              metadata: Optional[Dict] = None) -> bool
```

**Purpose**: Create a calibration template using 4 user-selected points

**Parameters**:
- `calibration_points`: Array of shape (4, 2) with corners in order: 
  [top-left, top-right, bottom-right, bottom-left]

**What it does**:
- Extracts ROI using perspective transform
- Calculates baseline image quality metrics
- Stores calibration data for future comparison

### 5. New Private Method: `_region_calibration_alignment()`
```python
def _region_calibration_alignment(self, image: np.ndarray, 
                                   template: MasterTemplate) -> Optional[AlignmentResult]
```

**Purpose**: Main alignment detection algorithm

**How it works**:
1. Extract SIFT features from template ROI and current image
2. Match features using FLANN-based matcher with Lowe's ratio test
3. Find homography transformation using RANSAC
4. Calculate position, rotation, and scale offsets
5. Extract current ROI and compare quality metrics
6. Determine if region is inside or outside image bounds

### 6. New Helper Methods

**`_calculate_image_quality()`**
```python
def _calculate_image_quality(self, gray_image: np.ndarray) -> Dict[str, float]
```
Calculates:
- **Brightness**: Mean pixel intensity
- **Contrast**: Standard deviation of pixels
- **Clipping**: Percentage of over/under-exposed pixels (0 or 255)
- **Saturation**: Histogram entropy (information content)

**`_calculate_lighting_offset()`**
```python
def _calculate_lighting_offset(self, master_quality: Dict[str, float],
                                 current_quality: Dict[str, float]) -> Dict[str, float]
```
Compares master and current quality metrics, calculating percentage differences.

### 7. Updated Dispatcher in `detect_alignment()`
```python
elif method == AlignmentMethod.REGION_CALIBRATION:
    result = self._region_calibration_alignment(image, master_template)
```

## Usage Workflow

### Step 1: Initial Calibration (Like Image 1)
```python
import cv2
import numpy as np
from alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

# Initialize detector
detector = AdvancedAlignmentDetector()

# Load master image
master_image = cv2.imread("master.jpg")

# Define 4 calibration points (from user clicks in UI)
calibration_points = np.array([
    [418, 475],   # Top-left (point 1)
    [1066, 478],  # Top-right (point 2)
    [1069, 794],  # Bottom-right (point 3)
    [416, 792]    # Bottom-left (point 4)
], dtype=np.float32)

# Create calibration template
detector.add_calibration_template(
    template_id="master_region",
    image=master_image,
    calibration_points=calibration_points
)
```

### Step 2: Real-time Alignment Detection (Like Image 2)
```python
# Load current/live image
current_image = cv2.imread("current.jpg")

# Detect alignment
result = detector.detect_alignment(
    image=current_image,
    template_id="master_region",
    method=AlignmentMethod.REGION_CALIBRATION
)

if result:
    # Position offset
    print(f"Position: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f}) px")
    
    # Rotation and scale
    print(f"Rotation: {result.rotation_offset:.2f}°")
    print(f"Scale: {result.scale_factor:.3f}")
    
    # Region status (INSIDE/OUTSIDE like in your image)
    status = result.lighting_offset.get('region_status', 'UNKNOWN')
    print(f"Region Status: {status}")
    
    # Directional guidance
    if status == 'OUTSIDE':
        print("⚠ Object needs realignment!")
        # Show directional arrows based on instructions
```

### Step 3: Image Quality Metrics (Like Image 3)
```python
if result.lighting_offset:
    lighting = result.lighting_offset
    
    # Display like your UI
    print("\nImage Quality Metrics:")
    print(f"Brightness:")
    print(f"  Master: {lighting['brightness_master']:.1f}")
    print(f"  Current: {lighting['brightness_current']:.1f}")
    print(f"  Difference: {lighting['brightness']:+.1f}%")
    
    print(f"Clipping:")
    print(f"  Master: {lighting['clipping_master']:.4f}")
    print(f"  Current: {lighting['clipping_current']:.4f}")
    print(f"  Difference: {lighting['clipping']:+.1f}%")
    
    print(f"Contrast:")
    print(f"  Master: {lighting['contrast_master']:.2f}")
    print(f"  Current: {lighting['contrast_current']:.2f}")
    print(f"  Difference: {lighting['contrast']:+.1f}%")
    
    print(f"Saturation:")
    print(f"  Master: {lighting['saturation_master']:.2f}")
    print(f"  Current: {lighting['saturation_current']:.2f}")
    print(f"  Difference: {lighting['saturation']:+.1f}%")
    
    # Overall quality
    quality = lighting.get('quality_score', 0.0)
    if quality > 0.8:
        print("\nQuality: EXCELLENT")
    elif quality > 0.6:
        print("\nQuality: GOOD")
    else:
        print("\nQuality: POOR")
```

## Files Created

1. **`alignment_algorithm.py`** (modified)
   - Added region calibration algorithm
   - Extended data structures
   - New methods for calibration and quality analysis

2. **`example_region_calibration.py`** (new)
   - Complete working examples
   - Simulated data test
   - Usage demonstrations

3. **`REGION_CALIBRATION_ALGORITHM.md`** (new)
   - Detailed technical documentation
   - Algorithm explanation
   - Performance characteristics
   - API reference

4. **`IMPLEMENTATION_SUMMARY.md`** (this file)
   - Quick start guide
   - Usage examples
   - Integration instructions

## Integration with Your System

To integrate this into your web interface:

### Frontend (JavaScript)
```javascript
// Step 1: User clicks 4 points on canvas
let calibrationPoints = [
    { x: 418, y: 475 },  // Point 1 (top-left)
    { x: 1066, y: 478 }, // Point 2 (top-right)
    { x: 1069, y: 794 }, // Point 3 (bottom-right)
    { x: 416, y: 792 }   // Point 4 (bottom-left)
];

// Step 2: Send to backend for calibration
await fetch('/api/calibrate', {
    method: 'POST',
    body: JSON.stringify({
        template_id: 'master',
        image_data: base64Image,
        calibration_points: calibrationPoints
    })
});

// Step 3: Real-time alignment check
const response = await fetch('/api/detect_alignment', {
    method: 'POST',
    body: JSON.stringify({
        template_id: 'master',
        image_data: currentImageBase64,
        method: 'region_calibration'
    })
});

const result = await response.json();

// Display results
if (result.lighting_offset.region_status === 'OUTSIDE') {
    showDirectionalArrows(result.instructions);
}

displayQualityMetrics(result.lighting_offset);
```

### Backend (Python/Flask)
```python
from flask import Flask, request, jsonify
from alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod
import cv2
import numpy as np
import base64

app = Flask(__name__)
detector = AdvancedAlignmentDetector()

@app.route('/api/calibrate', methods=['POST'])
def calibrate():
    data = request.json
    
    # Decode image
    image_data = base64.b64decode(data['image_data'])
    nparr = np.frombuffer(image_data, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    # Get calibration points
    points = np.array([
        [p['x'], p['y']] for p in data['calibration_points']
    ], dtype=np.float32)
    
    # Add template
    success = detector.add_calibration_template(
        template_id=data['template_id'],
        image=image,
        calibration_points=points
    )
    
    return jsonify({'success': success})

@app.route('/api/detect_alignment', methods=['POST'])
def detect_alignment():
    data = request.json
    
    # Decode image
    image_data = base64.b64decode(data['image_data'])
    nparr = np.frombuffer(image_data, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    # Detect alignment
    result = detector.detect_alignment(
        image=image,
        template_id=data['template_id'],
        method=AlignmentMethod.REGION_CALIBRATION
    )
    
    if result:
        return jsonify({
            'success': result.success,
            'position_offset': result.position_offset,
            'rotation_offset': result.rotation_offset,
            'scale_factor': result.scale_factor,
            'lighting_offset': result.lighting_offset,
            'instructions': result.instructions
        })
    else:
        return jsonify({'success': False, 'error': 'Detection failed'})
```

## Key Advantages

1. **User-Friendly**: Simple 4-point calibration matches your UI
2. **Comprehensive Metrics**: All metrics from your screenshots included
3. **Robust Tracking**: Works with rotation, scale, illumination changes
4. **Quality Assessment**: Automatic lighting quality comparison
5. **Directional Guidance**: Provides movement instructions for realignment
6. **Backward Compatible**: Doesn't break existing alignment methods

## Testing

Run the example:
```bash
cd backend
python3 example_region_calibration.py
```

Import test:
```bash
python3 -c "from alignment_algorithm import AlignmentMethod; print([m.value for m in AlignmentMethod])"
```

## Next Steps

1. **Test with Real Images**: Use actual camera images to validate
2. **Tune Parameters**: Adjust thresholds in config for your specific use case
3. **UI Integration**: Connect to your web interface for point selection
4. **Performance Optimization**: Profile and optimize if needed
5. **Add Visualization**: Draw region boundaries and quality indicators

## Questions?

The algorithm is fully implemented and ready to use. The key components are:

- ✅ 4-point calibration setup
- ✅ Position, rotation, scale detection  
- ✅ Lighting offset calculation (brightness, contrast, saturation, clipping)
- ✅ Inside/Outside region detection
- ✅ Movement instructions generation
- ✅ Full integration with existing code

You can now use `AlignmentMethod.REGION_CALIBRATION` in your application!

