# PyPylon Integration for Basler Cameras

This guide explains how to set up and use PyPylon with the Ford Vision Station Alignment UI for real Basler camera integration.

## Prerequisites

### 1. Basler Pylon SDK
First, you need to install the Basler Pylon SDK:

1. Download Pylon from: https://www.baslerweb.com/en/sales-support/downloads/software-downloads/
2. Install the appropriate version for your operating system
3. Make sure to install the development components

### 2. Python Environment
Create a Python virtual environment:

```bash
cd backend
python -m venv venv

# On Windows:
venv\Scripts\activate

# On Linux/Mac:
source venv/bin/activate
```

### 3. Install Dependencies
Install the required Python packages:

```bash
pip install -r requirements.txt
```

## Quick Start

### 1. Start the Python Backend
```bash
cd backend
python start_server.py
```

The server will start on `http://localhost:8000` with:
- REST API for camera control
- WebSocket for real-time video streaming
- Interactive API docs at `http://localhost:8000/docs`

### 2. Start the React Frontend
```bash
# In a new terminal
npm run dev
```

The React app will start on `http://localhost:5173`

## API Endpoints

### Camera Control
- `GET /camera/status` - Get camera status
- `POST /camera/initialize` - Initialize camera with config
- `POST /camera/start` - Start capturing
- `POST /camera/stop` - Stop capturing
- `GET /camera/devices` - List available cameras
- `POST /camera/settings` - Update camera settings

### Video Streaming
- `GET /camera/frame` - Get single frame (base64 JPEG)
- `WebSocket /camera/stream` - Real-time video stream

## Camera Configuration

The camera can be configured with the following parameters:

```typescript
interface CameraConfig {
  deviceId?: string;        // Camera serial number
  width?: number;           // Image width (default: 1280)
  height?: number;          // Image height (default: 720)
  fps?: number;             // Frames per second (default: 30)
  exposureTime?: number;    // Exposure time in microseconds
  gain?: number;            // Camera gain
}
```

## Usage in React

```typescript
import { baslerCameraService } from './services/cameraService';

// Initialize camera
const success = await baslerCameraService.initialize({
  width: 1920,
  height: 1080,
  fps: 30,
  exposureTime: 10000,  // 10ms
  gain: 1.0
});

// Start capturing
await baslerCameraService.startCapture((frame) => {
  // Process frame data
  console.log('Frame received:', frame.width, 'x', frame.height);
});

// Stop capturing
await baslerCameraService.stopCapture();
```

## Camera Settings

You can adjust camera settings in real-time:

```typescript
// Set exposure time (in microseconds)
await baslerCameraService.setExposureTime(5000);

// Set gain
await baslerCameraService.setGain(2.0);
```

## Troubleshooting

### PyPylon Installation Issues
If you get import errors for PyPylon:

1. Make sure Pylon SDK is installed
2. Check that the Pylon libraries are in your system PATH
3. On Windows, you may need to install Visual C++ Redistributables

### Camera Not Detected
1. Check that the camera is connected via USB3 or GigE
2. Verify camera drivers are installed
3. Try running the Pylon Viewer to test camera connectivity

### WebSocket Connection Issues
1. Ensure the backend server is running on port 8000
2. Check firewall settings
3. Verify CORS settings in the backend

## Development

### Adding New Camera Features
1. Extend the `CameraConfig` interface
2. Add new API endpoints in `camera_server.py`
3. Update the `BaslerCameraService` class
4. Add UI controls in the React components

### Debugging
- Check browser console for frontend errors
- Monitor backend logs for camera issues
- Use the API docs at `http://localhost:8000/docs` to test endpoints

## Production Deployment

For production deployment:

1. Use a production ASGI server like Gunicorn
2. Configure proper CORS settings
3. Set up SSL/TLS for secure connections
4. Implement proper error handling and logging
5. Add authentication if needed

## Supported Camera Models

This integration supports all Basler cameras compatible with the Pylon SDK:
- ace series (USB3, GigE)
- dart series
- pulse series
- And other Pylon-compatible cameras

## Performance Notes

- For high-resolution cameras, consider reducing frame rate
- WebSocket streaming is optimized for real-time display
- Single frame capture is better for image processing
- Adjust JPEG quality in the backend for bandwidth optimization
