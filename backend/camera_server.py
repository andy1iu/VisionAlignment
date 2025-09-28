#!/usr/bin/env python3
"""
Basler Camera Server using PyPylon
This server provides a REST API to control Basler cameras and stream video frames
"""

import asyncio
import base64
import json
import logging
from io import BytesIO
from typing import Optional, Dict, Any
import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import uvicorn

try:
    from pypylon import pylon
    PYPYLON_AVAILABLE = True
    print("✓ PyPylon 4.x is available")
except ImportError:
    PYPYLON_AVAILABLE = False
    print("Warning: PyPylon not available. Install with: pip install pypylon")

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Basler Camera Server", version="1.0.0")

# CORS middleware for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CameraConfig(BaseModel):
    device_id: Optional[str] = None
    width: int = 1280
    height: int = 720
    fps: int = 30
    exposure_time: Optional[float] = None
    gain: Optional[float] = None

class CameraStatus(BaseModel):
    connected: bool
    capturing: bool
    device_info: Optional[Dict[str, Any]] = None
    error: Optional[str] = None

class BaslerCameraManager:
    def __init__(self):
        self.camera = None
        self.converter = None
        self.is_capturing = False
        self.device_info = None
        
    def initialize(self, config: CameraConfig) -> bool:
        """Initialize Basler camera with given configuration"""
        try:
            if not PYPYLON_AVAILABLE:
                raise Exception("PyPylon not available")
                
            # Create an instant camera object
            self.camera = pylon.InstantCamera(pylon.TlFactory.GetInstance().CreateFirstDevice())
            
            # Open the camera
            self.camera.Open()
            
            # Get device information
            self.device_info = {
                "model": self.camera.DeviceInfo.GetModelName(),
                "serial": self.camera.DeviceInfo.GetSerialNumber(),
                "vendor": self.camera.DeviceInfo.GetVendorName(),
                "firmware": self.camera.DeviceInfo.GetFirmwareVersion(),
            }
            
            # Configure camera settings
            if config.exposure_time:
                self.camera.ExposureTime.SetValue(config.exposure_time)
            if config.gain:
                self.camera.Gain.SetValue(config.gain)
                
            # Set pixel format to RGB8 (PyPylon 4.x compatible)
            self.camera.PixelFormat.SetValue(pylon.PixelType_RGB8packed)
            
            # Create converter for image processing
            self.converter = pylon.ImageFormatConverter()
            self.converter.OutputPixelFormat = pylon.PixelType_BGR8packed
            self.converter.OutputBitAlignment = pylon.OutputBitAlignment_MsbAligned
            
            logger.info(f"Camera initialized: {self.device_info}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to initialize camera: {e}")
            self.device_info = {"error": str(e)}
            return False
    
    def start_capturing(self) -> bool:
        """Start camera capturing"""
        try:
            if not self.camera:
                return False
                
            self.camera.StartGrabbing(pylon.GrabStrategy_LatestImageOnly)
            self.is_capturing = True
            logger.info("Camera capturing started")
            return True
            
        except Exception as e:
            logger.error(f"Failed to start capturing: {e}")
            return False
    
    def stop_capturing(self):
        """Stop camera capturing"""
        try:
            if self.camera and self.is_capturing:
                self.camera.StopGrabbing()
                self.is_capturing = False
                logger.info("Camera capturing stopped")
        except Exception as e:
            logger.error(f"Failed to stop capturing: {e}")
    
    def grab_frame(self) -> Optional[np.ndarray]:
        """Grab a single frame from the camera"""
        try:
            if not self.camera or not self.is_capturing:
                return None
                
            # Grab one image
            grab_result = self.camera.RetrieveResult(5000, pylon.TimeoutHandling_ThrowException)
            
            if grab_result.GrabSucceeded():
                # Convert to OpenCV format
                image = self.converter.Convert(grab_result)
                img = image.GetArray()
                grab_result.Release()
                return img
            else:
                grab_result.Release()
                return None
                
        except Exception as e:
            logger.error(f"Failed to grab frame: {e}")
            return None
    
    def get_status(self) -> CameraStatus:
        """Get current camera status"""
        return CameraStatus(
            connected=self.camera is not None,
            capturing=self.is_capturing,
            device_info=self.device_info
        )
    
    def dispose(self):
        """Clean up camera resources"""
        try:
            self.stop_capturing()
            if self.camera:
                self.camera.Close()
                self.camera = None
            logger.info("Camera disposed")
        except Exception as e:
            logger.error(f"Error disposing camera: {e}")

# Global camera manager instance
camera_manager = BaslerCameraManager()

@app.get("/")
async def root():
    return {"message": "Basler Camera Server", "pypylon_available": PYPYLON_AVAILABLE}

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
        raise HTTPException(status_code=404, detail="No frame available")
    
    # Encode frame as JPEG
    _, buffer = cv2.imencode('.jpg', frame)
    frame_base64 = base64.b64encode(buffer).decode('utf-8')
    
    return {
        "frame": frame_base64,
        "width": frame.shape[1],
        "height": frame.shape[0],
        "timestamp": asyncio.get_event_loop().time()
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
                    "timestamp": asyncio.get_event_loop().time()
                })
            else:
                # Send error message
                await websocket.send_json({
                    "type": "error",
                    "message": "Failed to grab frame"
                })
            
            # Small delay to control frame rate
            await asyncio.sleep(1/30)  # 30 FPS
            
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.close()

@app.get("/camera/devices")
async def get_available_devices():
    """Get list of available Basler cameras"""
    try:
        if not PYPYLON_AVAILABLE:
            return {"devices": [], "error": "PyPylon not available"}
            
        # Get all available devices
        tl_factory = pylon.TlFactory.GetInstance()
        devices = tl_factory.EnumerateDevices()
        
        device_list = []
        for device in devices:
            device_info = {
                "serial_number": device.GetSerialNumber(),
                "model_name": device.GetModelName(),
                "vendor_name": device.GetVendorName(),
                "friendly_name": device.GetFriendlyName(),
                "device_class": device.GetDeviceClass(),
            }
            device_list.append(device_info)
        
        return {"devices": device_list}
        
    except Exception as e:
        logger.error(f"Failed to enumerate devices: {e}")
        return {"devices": [], "error": str(e)}

@app.post("/camera/settings")
async def update_camera_settings(settings: Dict[str, Any]):
    """Update camera settings like exposure time, gain, etc."""
    try:
        if not camera_manager.camera:
            raise HTTPException(status_code=400, detail="Camera not initialized")
        
        # Update exposure time
        if "exposure_time" in settings:
            camera_manager.camera.ExposureTime.SetValue(float(settings["exposure_time"]))
        
        # Update gain
        if "gain" in settings:
            camera_manager.camera.Gain.SetValue(float(settings["gain"]))
        
        # Update pixel format
        if "pixel_format" in settings:
            camera_manager.camera.PixelFormat.SetValue(settings["pixel_format"])
        
        return {"success": True, "message": "Settings updated"}
        
    except Exception as e:
        logger.error(f"Failed to update settings: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.on_event("shutdown")
async def shutdown_event():
    """Clean up on server shutdown"""
    camera_manager.dispose()

if __name__ == "__main__":
    uvicorn.run(
        "camera_server:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
