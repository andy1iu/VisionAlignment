# Phone Camera Setup Guide

This guide explains how to use your phone camera with the Ford Vision Alignment backend server via RTSP streaming.

## Quick Start

Your phone camera RTSP URL is configured as: **`rtsp://10.0.0.24:8554/live.sdp`**

### Option 1: Automated Startup (Recommended)

Run the automated startup script that will start the server and configure the phone camera:

```bash
cd backend
python3 start_with_phone_camera.py
```

This script will:
1. Start the camera server
2. Wait for it to be ready
3. Automatically initialize with your phone camera
4. Start capturing frames
5. Display status and useful endpoints

### Option 2: Manual Configuration

1. **Start the server:**
   ```bash
   cd backend
   python3 start_server.py
   ```

2. **Initialize the camera with RTSP URL:**
   ```bash
   curl -X POST http://localhost:8000/camera/initialize \
     -H "Content-Type: application/json" \
     -d '{"stream_url": "rtsp://10.0.0.24:8554/live.sdp", "width": 720, "height": 540}'
   ```

3. **Start capturing:**
   ```bash
   curl -X POST http://localhost:8000/camera/start
   ```

4. **Check status:**
   ```bash
   curl http://localhost:8000/camera/status
   ```

## Configuration

### Update RTSP URL

Edit the `phone_camera_config.json` file to change your phone camera settings:

```json
{
  "phone_camera": {
    "rtsp_url": "rtsp://10.0.0.24:8554/live.sdp",
    "width": 720,
    "height": 540,
    "fps": 30
  }
}
```

## Testing the Connection

Before starting the server, you can test if your phone camera is accessible:

```bash
cd backend
python3 test_phone_camera.py
```

This will:
- Check network connectivity to your phone
- Test RTSP connection with both TCP and UDP transports
- Attempt to capture test frames
- Provide troubleshooting suggestions if connection fails

## Phone RTSP Apps

To stream your phone camera via RTSP, you need an RTSP server app on your phone. Popular options:

### Android:
- **IP Webcam** (Recommended)
  - Download from Google Play Store
  - Open app, scroll down and tap "Start server"
  - Note the RTSP URL displayed (e.g., `rtsp://192.168.1.xxx:8554/video`)
  
- **RTSP Camera Server**
  - Dedicated RTSP streaming app
  - Simple interface, good performance

- **DroidCam** (supports multiple protocols)
  - Can stream via RTSP, HTTP, or USB
  - Works well with various applications

### iOS:
- **iVCam** (supports RTSP)
- **EpocCam** (supports network streaming)
- **Camera for OBS Studio** (RTSP support)

## Network Requirements

1. **Same Network**: Your phone and computer must be on the same WiFi network or local network
2. **IP Address**: Note your phone's IP address (usually shown in the RTSP app)
3. **Port**: Default RTSP port is typically 8554
4. **Firewall**: Ensure firewalls allow RTSP traffic (port 8554)

## Checking Your Phone's IP Address

### On Android:
1. Settings → Wi-Fi → Connected network → Advanced
2. Or use the RTSP app, which usually displays the IP

### On iOS:
1. Settings → Wi-Fi → (i) next to connected network
2. Or use the RTSP app

## API Endpoints

Once the server is running with your phone camera:

### Get Camera Status
```bash
GET http://localhost:8000/camera/status
```

### Get Single Frame
```bash
GET http://localhost:8000/camera/frame
```
Returns a base64-encoded JPEG image

### WebSocket Streaming
```
ws://localhost:8000/camera/stream
```
Real-time frame streaming over WebSocket

### Stop Camera
```bash
POST http://localhost:8000/camera/stop
```

### Reinitialize Camera
```bash
POST http://localhost:8000/camera/initialize
Content-Type: application/json

{
  "stream_url": "rtsp://10.0.0.24:8554/live.sdp",
  "width": 720,
  "height": 540,
  "fps": 30
}
```

## Troubleshooting

### Connection Times Out
- **Check network**: Ensure phone and computer are on same network
- **Verify IP**: Confirm the phone's IP address hasn't changed
- **Test ping**: `ping 10.0.0.24` to check connectivity
- **Restart RTSP app**: Close and reopen the RTSP server app on your phone
- **Try different transport**: The server automatically tries both TCP and UDP

### No Frames Received
- **Check stream is active**: Make sure the RTSP app is actively streaming
- **Verify URL**: Confirm the RTSP URL path matches your app's configuration
- **Check format**: Some apps use different paths like `/h264` or `/live` instead of `/live.sdp`
- **Try browser test**: Some RTSP apps provide an HTTP preview URL for testing

### Poor Performance
- **Reduce resolution**: Lower the width/height in configuration
- **Reduce FPS**: Lower the fps setting (try 15 or 20)
- **Use TCP**: TCP transport is more reliable but slightly slower than UDP
- **Check WiFi signal**: Ensure strong WiFi connection on phone
- **Close other apps**: Close unnecessary apps on phone to free resources

### Port Already in Use
If port 8000 is already in use, you can change it in `camera_server.py`:
```python
uvicorn.run(
    "camera_server:app",
    host="0.0.0.0",
    port=8001,  # Change this
    reload=True
)
```

## Advanced Usage

### Using with Frontend

The frontend React application can connect to the camera server. Once the server is running with your phone camera:

1. Start the frontend:
   ```bash
   npm run dev
   ```

2. The frontend will automatically connect to `http://localhost:8000`

3. The camera stream should appear in the UI

### Multiple Camera Support

The server supports multiple cameras. To use multiple cameras, specify a camera ID:

```bash
# Initialize camera with specific ID
curl -X POST http://localhost:8000/camera/phone/initialize \
  -H "Content-Type: application/json" \
  -d '{"stream_url": "rtsp://10.0.0.24:8554/live.sdp"}'

# Access specific camera stream
ws://localhost:8000/camera/phone/stream
```

## Technical Details

### Supported Transports
- **TCP**: More reliable, better for WiFi, slightly higher latency
- **UDP**: Lower latency, less reliable, better for local networks

The server automatically tries TCP first, then falls back to UDP if needed.

### Frame Rotation
The backend automatically rotates frames 90° clockwise for vertical orientation. This matches the expected orientation for the Ford Vision Alignment application.

### Timeout Settings
- Connection timeout: 5 seconds
- Read timeout: 5 seconds
- Stream timeout: 30 seconds

These can be adjusted in `camera_server.py` if needed.

## Support

If you encounter issues not covered here:

1. Check server logs for detailed error messages
2. Run the test script: `python3 test_phone_camera.py`
3. Verify RTSP app is running and showing the correct URL
4. Ensure firewall isn't blocking connections
5. Try restarting both the phone app and the backend server

## Files Reference

- `phone_camera_config.json` - Camera configuration file
- `test_phone_camera.py` - Connection test script
- `start_with_phone_camera.py` - Automated startup script
- `camera_server.py` - Main camera server
- `start_server.py` - Standard server startup


