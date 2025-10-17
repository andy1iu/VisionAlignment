

# Region Calibration Web UI - User Guide

## Overview

The Region Calibration Web UI provides an interactive interface for the 4-point calibration alignment system. It allows you to:

- Select 4 calibration points on a master image
- Monitor real-time alignment with directional guidance
- View image quality metrics comparison
- Use either uploaded images or live webcam feed

## Quick Start

### 1. Start the Server

```bash
cd /home/totech711/projects/ford-vision-alignment/backend
./start_calibration_server.sh
```

Or manually:

```bash
python3 region_calibration_server.py
```

### 2. Access the UI

Open your web browser and navigate to:

```
http://localhost:5001
```

### 3. Calibration Workflow

#### Step 1: Load Master Image

**Option A: Upload Image**
- Click "📁 Upload Image"
- Select your master/reference image

**Option B: Use Webcam**
- Click "📷 Start Webcam"
- Allow browser to access your camera
- Position the object in view

#### Step 2: Select 4 Calibration Points

Click on the image to place 4 corner points in this order:

1. **Point 1** (Red): Top-Left corner
2. **Point 2** (Blue): Top-Right corner
3. **Point 3** (Orange): Bottom-Right corner
4. **Point 4** (Green): Bottom-Left corner

**Tips:**
- Click within the image bounds
- Points will connect to form a quadrilateral
- Use "↺ Clear Points" to start over

#### Step 3: Calibrate

- Once all 4 points are selected, click "✓ Calibrate"
- Wait for confirmation message
- Status indicator will turn green

#### Step 4: Real-Time Alignment Detection

**With Webcam:**
- Alignment detection starts automatically
- Move the object to see real-time feedback

**With Static Images:**
- Upload a new image to detect alignment
- Results update automatically

## UI Components

### Status Panel

**Calibration Status**
- 🔴 Red dot: Not calibrated
- 🟢 Green dot: Calibrated and ready

**Calibration Points List**
- Shows coordinates of selected points
- Updates in real-time as you click

### Alignment Panel

**Region Status**
- **INSIDE** (Green): Object is within calibrated region
- **OUTSIDE** (Red): Object needs realignment

**Directional Guide**
- Visual 3×3 grid showing movement direction
- Yellow cells indicate which direction to move
- Central "TARGET" cell shows ideal position

**Movement Instructions**
- **Move Right**: Horizontal adjustment (mm)
  - Positive = move right
  - Negative = move left
- **Move Up**: Vertical adjustment (mm)
  - Positive = move down  
  - Negative = move up
- **Rotate CCW**: Rotation adjustment (degrees)
  - Positive = rotate counterclockwise
  - Negative = rotate clockwise
- **Move Closer**: Distance adjustment (mm)
  - Positive = move closer to camera
  - Negative = move away from camera

### Quality Metrics Panel

**Brightness**
- Master: Reference brightness value
- Current: Current brightness value
- Percentage change from master

**Contrast**
- Master: Reference contrast value
- Current: Current contrast value
- Percentage change from master

**Clipping**
- Master: Reference clipping percentage
- Current: Current clipping percentage
- Shows over/under-exposed pixels

**Saturation**
- Master: Reference saturation value
- Current: Current saturation value
- Information content of histogram

**Color Coding:**
- 🟢 Green: Improvement (negative %)
- 🔴 Red: Degradation (positive %)
- ⚪ Gray: Minimal change (<5%)

## API Endpoints

### POST /api/calibrate

Calibrate with 4 corner points.

**Request:**
```json
{
    "image": "base64_encoded_image",
    "points": [[x1, y1], [x2, y2], [x3, y3], [x4, y4]]
}
```

**Response:**
```json
{
    "success": true,
    "template_id": "master_20250117_123456",
    "master_quality": {
        "brightness": 155.0,
        "contrast": 31.76,
        "clipping": 0.012,
        "saturation": 12.65
    },
    "roi_size": [400, 300]
}
```

### POST /api/detect_alignment

Detect alignment in current image.

**Request:**
```json
{
    "image": "base64_encoded_image"
}
```

**Response:**
```json
{
    "success": true,
    "percent_match": 85.5,
    "confidence": 0.82,
    "position_offset": {
        "x": 12.5,
        "y": -8.3
    },
    "rotation_offset": -3.2,
    "scale_factor": 1.02,
    "instructions": {
        "moveRight": -12.5,
        "moveUp": 8.3,
        "rotateCCW": 3.2,
        "moveCloser": -2.0
    },
    "lighting_offset": {
        "brightness": -11.7,
        "contrast": -11.5,
        "clipping": 1.21,
        "saturation": -0.2,
        "brightness_master": 155.0,
        "brightness_current": 143.34,
        "region_status": "OUTSIDE",
        "quality_score": 0.95
    }
}
```

### POST /api/reset

Reset calibration state.

**Response:**
```json
{
    "success": true,
    "message": "Calibration reset successfully"
}
```

### GET /api/status

Get current calibration status.

**Response:**
```json
{
    "has_template": true,
    "template_id": "master_20250117_123456",
    "points_count": 4
}
```

## Keyboard Shortcuts

- **Esc**: Clear current points
- **Space**: Trigger calibration (when 4 points selected)
- **R**: Reset calibration

## Troubleshooting

### Webcam Not Working

1. **Check browser permissions:**
   - Chrome: Settings → Privacy → Camera
   - Firefox: Preferences → Privacy & Security → Permissions

2. **Use HTTPS:**
   - Webcam requires secure context (localhost is OK)

3. **Try different browser:**
   - Chrome, Firefox, Edge recommended

### Alignment Detection Fails

1. **Check object visibility:**
   - Ensure calibrated region is visible
   - Adequate lighting required

2. **Verify calibration points:**
   - Points should form a clear quadrilateral
   - Points should be in correct order

3. **Check image quality:**
   - Sufficient texture/features needed
   - Avoid motion blur

### Poor Quality Metrics

1. **Lighting consistency:**
   - Use consistent lighting between master and current
   - Avoid shadows and reflections

2. **Camera settings:**
   - Lock exposure, white balance
   - Disable auto-focus during detection

3. **Image resolution:**
   - Higher resolution = better accuracy
   - Minimum 640×480 recommended

## Performance Tips

### For Real-Time Detection

1. **Reduce resolution:**
   - Lower webcam resolution for faster processing
   - 640×480 or 800×600 is usually sufficient

2. **Adjust detection rate:**
   - Edit JavaScript: Change `setTimeout` interval
   - Default: 1 detection per second

3. **Optimize lighting:**
   - Good lighting reduces processing time
   - Consistent lighting improves accuracy

### For Best Accuracy

1. **Use high-resolution images:**
   - 1280×960 or higher recommended
   - More features = better matching

2. **Select distinct points:**
   - Choose corners with clear features
   - Avoid featureless/uniform areas

3. **Stable mounting:**
   - Minimize camera shake
   - Use tripod or fixed mount

## Advanced Configuration

### Server Configuration

Edit `region_calibration_server.py`:

```python
# Change port
app.run(host='0.0.0.0', port=5001, debug=True)

# Disable debug mode for production
app.run(host='0.0.0.0', port=5001, debug=False)
```

### Algorithm Parameters

Edit `alignment_algorithm.py`:

```python
# SIFT parameters
"sift": {
    "max_features": 500,
    "contrast_threshold": 0.02,
    "edge_threshold": 6,
    "min_match_count": 6,
    "ratio_threshold": 0.7
}

# Adjust minimum match ratio
# In _region_calibration_alignment():
success=match_ratio >= 0.3  # Lower = more lenient
```

### UI Customization

Edit `templates/region_calibration.html`:

**Colors:**
```css
/* Change theme colors */
background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
```

**Detection Rate:**
```javascript
// In static/region_calibration.js
setTimeout(captureWebcamFrame, 500); // 2 FPS capture
setInterval(detectAlignment, 1000);   // 1 FPS detection
```

## Security Considerations

### For Production Deployment

1. **Use HTTPS:**
   ```bash
   # Use reverse proxy (nginx, Apache)
   # Or use Flask-SSLify
   ```

2. **Add authentication:**
   ```python
   # Add Flask-Login or JWT authentication
   ```

3. **Limit file uploads:**
   ```python
   app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB
   ```

4. **CORS restrictions:**
   ```python
   CORS(app, origins=['https://yourdomain.com'])
   ```

## Integration Examples

### Python Client

```python
import requests
import base64

# Load image
with open('master.jpg', 'rb') as f:
    img_data = base64.b64encode(f.read()).decode()

# Calibrate
response = requests.post('http://localhost:5001/api/calibrate', json={
    'image': f'data:image/jpeg;base64,{img_data}',
    'points': [[100, 100], [500, 100], [500, 400], [100, 400]]
})

print(response.json())

# Detect alignment
with open('current.jpg', 'rb') as f:
    img_data = base64.b64encode(f.read()).decode()

response = requests.post('http://localhost:5001/api/detect_alignment', json={
    'image': f'data:image/jpeg;base64,{img_data}'
})

result = response.json()
print(f"Region Status: {result['lighting_offset']['region_status']}")
print(f"Move Right: {result['instructions']['moveRight']:.2f} mm")
```

### JavaScript Client

```javascript
async function calibrateImage(imageFile, points) {
    const reader = new FileReader();
    reader.readAsDataURL(imageFile);
    
    reader.onload = async () => {
        const response = await fetch('http://localhost:5001/api/calibrate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                image: reader.result,
                points: points
            })
        });
        
        const data = await response.json();
        console.log('Calibration result:', data);
    };
}
```

## Support and Debugging

### Enable Detailed Logging

```python
# In region_calibration_server.py
logging.basicConfig(
    level=logging.DEBUG,  # Change to DEBUG
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
```

### Check Server Logs

```bash
# Server logs appear in terminal
# Look for errors or warnings
```

### Browser Console

```javascript
// Open Developer Tools (F12)
// Check Console tab for errors
// Check Network tab for API requests
```

## Version History

- **v1.0.0** (2025-01-17)
  - Initial release
  - 4-point calibration
  - Real-time alignment detection
  - Quality metrics comparison
  - Webcam support

## License

Part of the Ford Vision Alignment System.

## Contact

For issues or questions, refer to the main project documentation.

