# Region Calibration Integration Guide

This guide explains how to use the newly integrated region calibration functionality in your Ford Vision Alignment system.

## Overview

The region calibration feature has been integrated from `region_calibration_server.py` directly into your camera nodes in the Camera Management dashboard and Factory Pipeline. It allows you to:

1. **Calibrate** a master template by selecting 4 corner points on a reference image
2. **Detect alignment** in real-time using region-based tracking
3. **Monitor quality metrics** like brightness, contrast, clipping, and saturation
4. **Track region status** (INSIDE/OUTSIDE calibrated bounds)

## Architecture

### Backend (FastAPI)
- **File**: `backend/camera_server.py`
- **Port**: 8000
- **New Endpoints**:
  - `POST /calibration/calibrate` - Calibrate with 4 points
  - `POST /calibration/detect_alignment` - Detect alignment
  - `POST /calibration/reset` - Reset calibration
  - `GET /calibration/status` - Get calibration status

### Frontend (React + Vite)
- **Port**: 3000 (from `vite.config.ts`)
- **Modified Components**:
  - `src/components/CameraPanel.tsx` - Added calibration mode toggle
  - `src/components/CalibrationPointSelector.tsx` - Interactive point selector (used in overlay)
- **New Service**:
  - `src/services/calibrationService.ts` - API client for calibration

## How to Use

### Step 1: Start the Backend Server

```bash
cd backend
python start_server.py
```

This will:
- Start the FastAPI server on `http://localhost:8000`
- Initialize your camera (Basler or RTSP stream from `.env.local`)
- Load the alignment algorithm with calibration support

### Step 2: Start the Frontend

```bash
npm run dev
```

This will:
- Start the Vite dev server on `http://localhost:3000`
- Launch your React application

### Step 3: Access Camera Nodes

Navigate to the dashboard and access your camera nodes through either:
- **Camera Management** - Click on any camera feed
- **Factory Pipeline** - Click on any camera station node

### Step 4: Calibrate Your Region

In any camera node view, you'll see a **"Calibrate Region"** button in the header.

1. **Click "Calibrate Region"**
   - This captures the current camera frame
   - Opens the calibration overlay

2. **Select 4 Corner Points**
   - Click on 4 corners of the region you want to track
   - Order: Top-Left → Top-Right → Bottom-Right → Bottom-Left
   - Points are color-coded and labeled:
     - 🔴 Top-Left
     - 🟢 Top-Right
     - 🔵 Bottom-Right
     - 🟣 Bottom-Left
   - The calibration will auto-submit when all 4 points are selected

3. **Real-Time Detection Starts Automatically**
   - Once calibrated, the system automatically starts region alignment detection
   - A status indicator appears in the top-right showing:
     - ✅ **Region Calibration Active**
     - Percent match (alignment score)
     - Region status (INSIDE/OUTSIDE)
     - Position offsets (X, Y)
     - Rotation offset

4. **Reset Calibration** (if needed)
   - The "Calibrate Region" button changes to "Reset Calibration"
   - Click to clear the calibration and start over

## API Reference

### Calibration Service (Frontend)

```typescript
import { calibrationService } from './services/calibrationService'

// Calibrate with 4 points
const result = await calibrationService.calibrate(
  'template_id',
  [
    { x: 100, y: 100 },  // Top-left
    { x: 500, y: 100 },  // Top-right
    { x: 500, y: 400 },  // Bottom-right
    { x: 100, y: 400 }   // Bottom-left
  ],
  'default' // camera_id
)

// Detect alignment
const alignment = await calibrationService.detectAlignment('template_id', 'default')

// Reset calibration
await calibrationService.resetCalibration('template_id')

// Get status
const status = await calibrationService.getStatus('template_id')
```

### Backend API Endpoints

#### POST `/calibration/calibrate`
**Request:**
```json
{
  "template_id": "master_template",
  "camera_id": "default",
  "points": [[x1, y1], [x2, y2], [x3, y3], [x4, y4]]
}
```

**Response:**
```json
{
  "success": true,
  "template_id": "master_template",
  "master_quality": {
    "brightness": 128.5,
    "contrast": 45.2,
    "clipping": 2.3,
    "saturation": 85.7
  },
  "roi_size": [400, 300],
  "message": "Calibration successful! Ready for alignment detection."
}
```

#### POST `/calibration/detect_alignment`
**Request:**
```json
{
  "template_id": "master_template",
  "camera_id": "default"
}
```

**Response:**
```json
{
  "success": true,
  "percent_match": 94.5,
  "confidence": 0.95,
  "position_offset": { "x": 12.5, "y": -8.3 },
  "rotation_offset": 2.1,
  "scale_factor": 1.02,
  "lighting_offset": {
    "region_status": "INSIDE",
    "brightness": 130.2,
    "contrast": 43.8,
    "clipping": 2.5,
    "saturation": 84.1
  },
  "calibration_center": { "x": 300, "y": 250 },
  "current_center": { "x": 312.5, "y": 241.7 }
}
```

## Environment Configuration

Make sure your `.env.local` file contains the camera stream URL:

```
rtsp://10.0.0.62:8554/live.sdp
```

This will be auto-loaded by `start_server.py` and used for camera initialization.

## Workflow Comparison

### Old Workflow (Separate Flask Server)
1. Run `python backend/region_calibration_server.py` (port 5001)
2. Access `http://localhost:5001` for calibration UI
3. Separate from main React app

### New Workflow (Integrated)
1. Run `python backend/start_server.py` (port 8000) - FastAPI with calibration
2. Run `npm run dev` (port 3000) - React app
3. Access `http://localhost:3000/calibration` for calibration UI
4. Fully integrated with existing alignment system

## Key Features

### 1. Seamless Integration
- **No separate page needed** - Calibration is built directly into each camera node
- **Per-camera calibration** - Each camera station can have its own calibration
- **Persistent state** - Calibrations are saved per template ID
- **Auto-detection** - Real-time alignment starts automatically after calibration

### 2. Region-Based Tracking
- Uses 4-point perspective transform
- Tracks specific ROI (Region of Interest)
- Better for fixed camera positions
- Independent of feature-based alignment

### 3. Quality Metrics Monitoring
- **Brightness**: Average pixel intensity
- **Contrast**: Standard deviation of pixel values
- **Clipping**: Percentage of over/under-exposed pixels
- **Saturation**: Color intensity

### 4. Region Status Detection
- **INSIDE**: Object is within calibrated bounds
- **OUTSIDE**: Object has moved outside bounds
- Helps detect misalignment quickly

### 5. Dual Alignment Modes
- **Standard Alignment** - Feature-based (ORB, SIFT, Template Matching)
- **Region Calibration** - 4-point region tracking
- Both can run simultaneously on the same camera
- Use standard alignment for template capture, region calibration for precision tracking

## Troubleshooting

### Camera Not Connecting
```bash
# Check if camera is available
curl http://localhost:8000/camera/status

# Initialize camera manually
curl -X POST http://localhost:8000/camera/initialize \
  -H "Content-Type: application/json" \
  -d '{"stream_url": "rtsp://10.0.0.62:8554/live.sdp"}'

# Start capturing
curl -X POST http://localhost:8000/camera/start
```

### Calibration Not Working
1. Ensure camera is initialized and capturing
2. Check that you have 4 distinct corner points
3. Verify points are in clockwise order starting from top-left
4. Check browser console for error messages

### Detection Failing
1. Verify calibration was successful
2. Ensure object is visible in frame
3. Check lighting conditions (compare quality metrics)
4. Try recalibrating if environment has changed

## Advanced Usage

### Programmatic Calibration

You can programmatically calibrate from your own components:

```typescript
import { calibrationService } from './services/calibrationService'

async function calibrateFromCoordinates() {
  const points = [
    { x: 100, y: 100 },
    { x: 500, y: 100 },
    { x: 500, y: 400 },
    { x: 100, y: 400 }
  ]

  const result = await calibrationService.calibrate('my_template', points, 'default')
  console.log('Calibration result:', result)

  // Start continuous detection
  setInterval(async () => {
    const alignment = await calibrationService.detectAlignment('my_template', 'default')
    console.log('Alignment:', alignment)
  }, 1000)
}
```

### Integration with Existing Alignment

You can combine region calibration with your existing alignment system:

```typescript
// In your component
import { alignmentService } from './services/alignmentService'
import { calibrationService } from './services/calibrationService'

// Use standard alignment for feature-based tracking
alignmentService.startContinuousDetection('template1', 'hybrid', 1000)

// Use region calibration for fixed-position tracking
setInterval(async () => {
  const regionAlignment = await calibrationService.detectAlignment('region_master', 'default')
  // Process region alignment results
}, 1000)
```

## Next Steps

1. **Add to Dashboard**: Create a button in `MainDashboard.tsx` to navigate to calibration
2. **Persist Templates**: Save calibration data to backend database
3. **Multi-Camera Support**: Extend to support multiple cameras
4. **Historical Data**: Track calibration drift over time
5. **Auto-Recalibration**: Detect when recalibration is needed

## Support

For issues or questions, check:
- Backend logs: `python backend/start_server.py` output
- Frontend logs: Browser DevTools console
- API documentation: `http://localhost:8000/docs`

Enjoy your integrated region calibration system!
