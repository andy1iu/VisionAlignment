#!/usr/bin/env python3
"""
Test Camera Script for PyPylon Integration
This script simulates a Basler camera for testing when no physical camera is available
"""

import asyncio
import base64
import json
import logging
import time
import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import uvicorn

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Test Camera Server", version="1.0.0")

# CORS middleware for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CameraConfig(BaseModel):
    device_id: str = "TEST_CAMERA_001"
    width: int = 1280
    height: int = 720
    fps: int = 30
    exposure_time: float = 10000.0
    gain: float = 1.0

class CameraStatus(BaseModel):
    connected: bool
    capturing: bool
    device_info: dict = None
    error: str = None

class TestCameraManager:
    def __init__(self):
        self.is_connected = False
        self.is_capturing = False
        self.device_info = None
        self.config = CameraConfig()
        self.frame_count = 0
        
    def initialize(self, config: CameraConfig) -> bool:
        """Initialize test camera with given configuration"""
        try:
            self.config = config
            self.device_info = {
                "model": "Test Basler Camera",
                "serial": config.device_id,
                "vendor": "Basler Test",
                "firmware": "1.0.0",
            }
            self.is_connected = True
            logger.info(f"Test camera initialized: {self.device_info}")
            return True
        except Exception as e:
            logger.error(f"Failed to initialize test camera: {e}")
            self.device_info = {"error": str(e)}
            return False
    
    def start_capturing(self) -> bool:
        """Start test camera capturing"""
        try:
            if not self.is_connected:
                return False
            self.is_capturing = True
            logger.info("Test camera capturing started")
            return True
        except Exception as e:
            logger.error(f"Failed to start capturing: {e}")
            return False
    
    def stop_capturing(self):
        """Stop test camera capturing"""
        try:
            self.is_capturing = False
            logger.info("Test camera capturing stopped")
        except Exception as e:
            logger.error(f"Failed to stop capturing: {e}")
    
    def generate_test_frame(self) -> np.ndarray:
        """Generate a test frame with moving patterns"""
        # Create a test frame with moving elements
        frame = np.zeros((self.config.height, self.config.width, 3), dtype=np.uint8)
        
        # Add a gradient background
        for y in range(self.config.height):
            for x in range(self.config.width):
                frame[y, x] = [
                    int(128 + 127 * np.sin(x * 0.01 + self.frame_count * 0.1)),
                    int(128 + 127 * np.sin(y * 0.01 + self.frame_count * 0.1)),
                    int(128 + 127 * np.sin((x + y) * 0.005 + self.frame_count * 0.05))
                ]
        
        # Add moving circles
        center_x = int(self.config.width // 2 + 200 * np.sin(self.frame_count * 0.05))
        center_y = int(self.config.height // 2 + 100 * np.cos(self.frame_count * 0.05))
        cv2.circle(frame, (center_x, center_y), 50, (0, 255, 0), -1)
        
        # Add moving rectangles
        rect_x = int(100 + 300 * np.sin(self.frame_count * 0.03))
        rect_y = int(100 + 200 * np.cos(self.frame_count * 0.03))
        cv2.rectangle(frame, (rect_x, rect_y), (rect_x + 100, rect_y + 80), (255, 0, 0), -1)
        
        # Add text with frame count
        cv2.putText(frame, f"Test Frame #{self.frame_count}", (50, 50), 
                   cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
        
        # Add timestamp
        timestamp = time.strftime("%H:%M:%S")
        cv2.putText(frame, timestamp, (50, 100), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Add alignment indicators
        cv2.putText(frame, "ALIGNMENT TEST PATTERN", (50, self.config.height - 50), 
                   cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 255), 2)
        
        # Add crosshairs
        center_x_full = self.config.width // 2
        center_y_full = self.config.height // 2
        cv2.line(frame, (center_x_full - 50, center_y_full), (center_x_full + 50, center_y_full), (255, 255, 0), 2)
        cv2.line(frame, (center_x_full, center_y_full - 50), (center_x_full, center_y_full + 50), (255, 255, 0), 2)
        
        self.frame_count += 1
        return frame
    
    def grab_frame(self) -> np.ndarray:
        """Grab a single frame from the test camera"""
        if not self.is_connected or not self.is_capturing:
            return None
        return self.generate_test_frame()
    
    def get_status(self) -> CameraStatus:
        """Get current camera status"""
        return CameraStatus(
            connected=self.is_connected,
            capturing=self.is_capturing,
            device_info=self.device_info
        )
    
    def dispose(self):
        """Clean up camera resources"""
        try:
            self.stop_capturing()
            self.is_connected = False
            logger.info("Test camera disposed")
        except Exception as e:
            logger.error(f"Error disposing camera: {e}")

# Global camera manager instance
camera_manager = TestCameraManager()

@app.get("/")
async def root():
    return {"message": "Test Camera Server", "pypylon_available": True}

@app.get("/camera/status")
async def get_camera_status():
    """Get current camera status"""
    return camera_manager.get_status()

@app.post("/camera/initialize")
async def initialize_camera(config: CameraConfig):
    """Initialize camera with given configuration"""
    success = camera_manager.initialize(config)
    return {"success": success, "status": camera_manager.get_status()}

@app.post("/camera/start")
async def start_camera():
    """Start camera capturing"""
    success = camera_manager.start_capturing()
    return {"success": success, "status": camera_manager.get_status()}

@app.post("/camera/stop")
async def stop_camera():
    """Stop camera capturing"""
    camera_manager.stop_capturing()
    return {"success": True, "status": camera_manager.get_status()}

@app.get("/camera/frame")
async def get_frame():
    """Get a single frame as base64 encoded image"""
    frame = camera_manager.grab_frame()
    if frame is None:
        return {"error": "No frame available"}
    
    # Encode frame as JPEG
    _, buffer = cv2.imencode('.jpg', frame)
    frame_base64 = base64.b64encode(buffer).decode('utf-8')
    
    return {
        "frame": frame_base64,
        "width": frame.shape[1],
        "height": frame.shape[0],
        "timestamp": time.time()
    }

@app.websocket("/camera/stream")
async def camera_stream(websocket: WebSocket):
    """WebSocket endpoint for real-time camera streaming"""
    await websocket.accept()
    
    try:
        while True:
            frame = camera_manager.grab_frame()
            if frame is not None:
                # Encode frame as JPEG
                _, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
                frame_base64 = base64.b64encode(buffer).decode('utf-8')
                
                # Send frame data
                await websocket.send_json({
                    "type": "frame",
                    "data": frame_base64,
                    "width": frame.shape[1],
                    "height": frame.shape[0],
                    "timestamp": time.time()
                })
            else:
                # Send error message
                await websocket.send_json({
                    "type": "error",
                    "message": "Failed to grab frame"
                })
            
            # Control frame rate
            await asyncio.sleep(1/30)  # 30 FPS
            
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.close()

@app.get("/camera/devices")
async def get_available_devices():
    """Get list of available test cameras"""
    return {
        "devices": [
            {
                "serial_number": "TEST_CAMERA_001",
                "model_name": "Test Basler Camera",
                "vendor_name": "Basler Test",
                "friendly_name": "Test Camera 1",
                "device_class": "TestDevice"
            },
            {
                "serial_number": "TEST_CAMERA_002", 
                "model_name": "Test Basler Camera Pro",
                "vendor_name": "Basler Test",
                "friendly_name": "Test Camera 2",
                "device_class": "TestDevice"
            }
        ]
    }

@app.post("/camera/settings")
async def update_camera_settings(settings: dict):
    """Update camera settings"""
    try:
        if not camera_manager.is_connected:
            return {"success": False, "message": "Camera not connected"}
        
        # Update settings
        if "exposure_time" in settings:
            camera_manager.config.exposure_time = float(settings["exposure_time"])
        if "gain" in settings:
            camera_manager.config.gain = float(settings["gain"])
        
        return {"success": True, "message": "Settings updated"}
        
    except Exception as e:
        logger.error(f"Failed to update settings: {e}")
        return {"success": False, "message": str(e)}

@app.on_event("shutdown")
async def shutdown_event():
    """Clean up on server shutdown"""
    camera_manager.dispose()

if __name__ == "__main__":
    print("Test Camera Server")
    print("=" * 40)
    print("This server simulates a Basler camera for testing")
    print("Server will be available at: http://localhost:8001")
    print("WebSocket endpoint: ws://localhost:8001/camera/stream")
    print("API documentation: http://localhost:8001/docs")
    print("\nPress Ctrl+C to stop the server\n")
    
    uvicorn.run(
        "test_camera:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        log_level="info"
    )
