#!/usr/bin/env python3
from __future__ import annotations
"""
Basler Camera Server using PyPylon
This server provides a REST API to control Basler cameras and stream video frames
"""

import asyncio
import base64
import json
import logging
import os
from io import BytesIO
from typing import Optional, Dict, Any
import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import uvicorn
import requests
import threading
import time

try:
    from pypylon import pylon
    PYPYLON_AVAILABLE = True
    print("✓ PyPylon 4.x is available")
except ImportError:
    PYPYLON_AVAILABLE = False
    print("Warning: PyPylon not available. Install with: pip install pypylon")

# Import alignment detector
try:
    from alignment_algorithm import alignment_detector, AlignmentMethod
    ALIGNMENT_AVAILABLE = True
    print("✓ Alignment algorithm is available")
except ImportError as e:
    ALIGNMENT_AVAILABLE = False
    print(f"Warning: Alignment algorithm not available: {e}")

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
    width: int = 720  # Will be rotated 90° CW, so request 720 width
    height: int = 540  # Will be rotated 90° CW, so request 540 height
    fps: int = 30
    exposure_time: Optional[float] = None
    gain: Optional[float] = None
    stream_url: Optional[str] = None

class CameraStatus(BaseModel):
    connected: bool
    capturing: bool
    device_info: Optional[Dict[str, Any]] = None
    error: Optional[str] = None

DEFAULT_CAMERA_ID = "default"


class CameraManagerRegistry:
    """Registry for managing multiple camera manager instances."""

    def __init__(self):
        self._managers: Dict[str, BaslerCameraManager] = {}
        self._lock = threading.Lock()

    def _normalize_id(self, camera_id: Optional[str]) -> str:
        return camera_id or DEFAULT_CAMERA_ID

    def get_manager(self, camera_id: Optional[str], create: bool = True) -> Optional[BaslerCameraManager]:
        normalized_id = self._normalize_id(camera_id)
        with self._lock:
            manager = self._managers.get(normalized_id)
            if manager is None and create:
                manager = BaslerCameraManager()
                self._managers[normalized_id] = manager
            return manager

    def dispose_manager(self, camera_id: Optional[str]):
        normalized_id = self._normalize_id(camera_id)
        with self._lock:
            manager = self._managers.pop(normalized_id, None)
        if manager:
            manager.dispose()

    def dispose_all(self):
        with self._lock:
            managers = list(self._managers.values())
            self._managers.clear()
        for manager in managers:
            manager.dispose()


class BaslerCameraManager:
    def __init__(self):
        self.camera = None
        self.converter = None
        self.is_capturing = False
        self.device_info = None
        self.mode = "basler"
        self.stream_url: Optional[str] = None
        self.video_capture: Optional[cv2.VideoCapture] = None
        self.stream_handler: Optional[str] = None  # 'opencv' or 'mjpeg'
        self.mjpeg_response: Optional[requests.Response] = None
        self.mjpeg_iterator = None
        self.mjpeg_buffer = bytearray()
        self.stream_thread: Optional[threading.Thread] = None
        self.latest_frame: Optional[np.ndarray] = None
        self.frame_lock = threading.Lock()
        self.capture_transport: Optional[str] = None

    def initialize(self, config: CameraConfig) -> bool:
        """Initialize Basler camera with given configuration"""
        try:
            # Clean up any existing resources before reinitializing
            self.dispose()

            if config.stream_url:
                self.mode = "stream"
                self.stream_url = config.stream_url
                self.stream_handler = None
                self.capture_transport = None

                if self._open_rtsp_stream(config.stream_url, transport="udp") or \
                   self._open_rtsp_stream(config.stream_url, transport="tcp"):
                    self.stream_handler = "opencv"
                    self.device_info = {
                        "model": "Network Stream",
                        "stream_url": config.stream_url,
                        "handler": f"opencv-{self.capture_transport}"
                    }
                    self.is_capturing = False
                    logger.info(f"Initialized network stream via OpenCV ({self.capture_transport}): {config.stream_url}")
                    return True

                # Clean up failed OpenCV attempt
                if self.video_capture:
                    self.video_capture.release()
                    self.video_capture = None

                # Fallback to manual MJPEG parsing if URL is HTTP(S)
                if config.stream_url.startswith("http://") or config.stream_url.startswith("https://"):
                    if self._open_mjpeg_stream():
                        self.stream_handler = "mjpeg"
                        self.device_info = {
                            "model": "Network MJPEG Stream",
                            "stream_url": config.stream_url,
                            "handler": "mjpeg"
                        }
                        self.is_capturing = False
                        logger.info(f"Initialized network MJPEG stream: {config.stream_url}")
                        return True

                raise Exception(f"Failed to open stream at {config.stream_url}")

            self.mode = "basler"
            self.stream_url = None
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
            if self.mode == "stream":
                if not self.stream_url:
                    return False
                if self.stream_handler == "opencv":
                    if not self.video_capture or not self.video_capture.isOpened():
                        if not self._open_rtsp_stream(self.stream_url, self.capture_transport or "udp"):
                            logger.error("Failed to (re)open network stream via OpenCV")
                            return False
                    self.is_capturing = True
                    logger.info("Network stream capturing started")
                    self._start_stream_thread()
                    return True

                if self.stream_handler == "mjpeg":
                    if not self._open_mjpeg_stream():
                        logger.error("Failed to (re)open MJPEG stream")
                        return False
                    self.is_capturing = True
                    logger.info("Network MJPEG stream capturing started")
                    return True

                logger.error("Unknown stream handler; cannot start")
                return False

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
            if self.mode == "stream":
                self.is_capturing = False
                self._stop_stream_thread()
                if self.stream_handler == "opencv" and self.video_capture:
                    self.video_capture.release()
                    self.video_capture = None
                if self.stream_handler == "mjpeg":
                    self._close_mjpeg_stream()
                logger.info("Network stream capturing stopped")
                return

            if self.camera and self.is_capturing:
                self.camera.StopGrabbing()
                self.is_capturing = False
                logger.info("Camera capturing stopped")
        except Exception as e:
            logger.error(f"Failed to stop capturing: {e}")
    
    def grab_frame(self) -> Optional[np.ndarray]:
        """Grab a single frame from the camera"""
        try:
            frame = None

            if self.mode == "stream":
                if not self.is_capturing:
                    return None

                if self.stream_handler == "opencv":
                    with self.frame_lock:
                        if self.latest_frame is not None:
                            frame = self.latest_frame.copy()
                    if frame is None:
                        return None

                elif self.stream_handler == "mjpeg":
                    frame = self._read_mjpeg_frame()
                    if frame is None:
                        return None
                else:
                    return None

            else:
                if not self.camera or not self.is_capturing:
                    return None

                # Grab one image
                grab_result = self.camera.RetrieveResult(5000, pylon.TimeoutHandling_ThrowException)

                if grab_result.GrabSucceeded():
                    # Convert to OpenCV format
                    image = self.converter.Convert(grab_result)
                    frame = image.GetArray()
                    grab_result.Release()
                else:
                    grab_result.Release()
                    return None

            # Rotate frame 90 degrees clockwise for vertical orientation
            if frame is not None:
                frame = cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)

            return frame

        except Exception as e:
            logger.error(f"Failed to grab frame: {e}")
            return None
    
    def get_status(self) -> CameraStatus:
        """Get current camera status"""
        if self.mode == "stream":
            if self.stream_handler == "opencv":
                connected = self.video_capture is not None and self.video_capture.isOpened()
            elif self.stream_handler == "mjpeg":
                connected = self.mjpeg_response is not None
            else:
                connected = False
            return CameraStatus(
                connected=connected,
                capturing=self.is_capturing,
                device_info=self.device_info
            )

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
            if self.video_capture:
                self.video_capture.release()
                self.video_capture = None
            self._close_mjpeg_stream()
            self.stream_url = None
            self.mode = "basler"
            self.stream_handler = None
            self.capture_transport = None
            self._stop_stream_thread()
            logger.info("Camera disposed")
        except Exception as e:
            logger.error(f"Error disposing camera: {e}")

    def _open_rtsp_stream(self, url: str, transport: str) -> bool:
        try:
            os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = f"rtsp_transport;{transport}"
            cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
            if cap and cap.isOpened():
                self.video_capture = cap
                self.capture_transport = transport
                return True
            if cap:
                cap.release()
            return False
        except Exception as e:
            logger.error(f"Failed to open RTSP stream via {transport}: {e}")
            return False

    def _open_mjpeg_stream(self) -> bool:
        if not self.stream_url:
            return False

        try:
            if self.mjpeg_response:
                self.mjpeg_response.close()
            self.mjpeg_response = requests.get(self.stream_url, stream=True, timeout=5)
            if self.mjpeg_response.status_code != 200:
                raise Exception(f"HTTP {self.mjpeg_response.status_code}")
            self.mjpeg_iterator = self.mjpeg_response.iter_content(chunk_size=1024)
            self.mjpeg_buffer = bytearray()
            return True
        except Exception as e:
            logger.error(f"Failed to open MJPEG stream: {e}")
            if self.mjpeg_response:
                self.mjpeg_response.close()
            self.mjpeg_response = None
            self.mjpeg_iterator = None
            self.mjpeg_buffer = bytearray()
            return False

    def _close_mjpeg_stream(self):
        if self.mjpeg_response:
            try:
                self.mjpeg_response.close()
            except Exception:
                pass
        self.mjpeg_response = None
        self.mjpeg_iterator = None
        self.mjpeg_buffer = bytearray()

    def _read_mjpeg_frame(self) -> Optional[np.ndarray]:
        if not self.mjpeg_iterator:
            if not self._open_mjpeg_stream():
                return None

        try:
            for chunk in self.mjpeg_iterator:
                self.mjpeg_buffer.extend(chunk)

                start = self.mjpeg_buffer.find(b'\xff\xd8')
                end = self.mjpeg_buffer.find(b'\xff\xd9')

                if start != -1 and end != -1 and end > start:
                    jpg_bytes = self.mjpeg_buffer[start:end + 2]
                    self.mjpeg_buffer = self.mjpeg_buffer[end + 2:]
                    np_bytes = np.frombuffer(jpg_bytes, dtype=np.uint8)
                    frame = cv2.imdecode(np_bytes, cv2.IMREAD_COLOR)
                    if frame is not None:
                        return frame

            logger.error("MJPEG stream ended unexpectedly")
            self._close_mjpeg_stream()
            return None
        except Exception as e:
            logger.error(f"Error reading MJPEG stream: {e}")
            self._close_mjpeg_stream()
            return None

    def _start_stream_thread(self):
        if self.stream_handler != "opencv" or not self.video_capture:
            return
        if self.stream_thread and self.stream_thread.is_alive():
            return

        self.latest_frame = None

        def _reader():
            while self.is_capturing:
                if not self.video_capture:
                    time.sleep(0.1)
                    continue
                ret, frame = self.video_capture.read()
                if ret and frame is not None:
                    with self.frame_lock:
                        self.latest_frame = frame
                else:
                    logger.warning("Stream frame grab failed, attempting reconnect")
                    if self.video_capture:
                        self.video_capture.release()
                    if not self._open_rtsp_stream(self.stream_url, self.capture_transport or "udp"):
                        time.sleep(1)
                        continue
            logger.info("Stream reader thread exiting")

        self.stream_thread = threading.Thread(target=_reader, daemon=True)
        self.stream_thread.start()

    def _stop_stream_thread(self):
        if self.stream_thread and self.stream_thread.is_alive():
            self.stream_thread.join(timeout=1.0)
        self.stream_thread = None
        with self.frame_lock:
            self.latest_frame = None

# Global camera registry
camera_registry = CameraManagerRegistry()


def _build_status_response(camera_id: Optional[str]) -> CameraStatus:
    manager = camera_registry.get_manager(camera_id, create=False)
    if manager:
        return manager.get_status()
    return CameraStatus(connected=False, capturing=False, device_info=None, error="Camera not initialized")


def _require_camera_manager(camera_id: Optional[str]) -> BaslerCameraManager:
    manager = camera_registry.get_manager(camera_id, create=False)
    if not manager:
        raise HTTPException(status_code=404, detail="Camera not initialized")
    return manager


def _initialize_camera(camera_id: Optional[str], config: CameraConfig) -> Dict[str, Any]:
    manager = camera_registry.get_manager(camera_id, create=True)
    success = manager.initialize(config)
    return {"success": success, "status": manager.get_status()}


def _start_camera(camera_id: Optional[str]) -> Dict[str, Any]:
    manager = camera_registry.get_manager(camera_id, create=True)
    success = manager.start_capturing()
    return {"success": success, "status": manager.get_status()}


def _stop_camera(camera_id: Optional[str]) -> Dict[str, Any]:
    manager = _require_camera_manager(camera_id)
    manager.stop_capturing()
    return {"success": True, "status": manager.get_status()}


def _apply_camera_settings(camera_id: Optional[str], settings: Dict[str, Any]) -> Dict[str, Any]:
    manager = _require_camera_manager(camera_id)
    if not manager.camera:
        raise HTTPException(status_code=400, detail="Camera not initialized")

    # Update exposure time
    if "exposure_time" in settings:
        manager.camera.ExposureTime.SetValue(float(settings["exposure_time"]))

    # Update gain
    if "gain" in settings:
        manager.camera.Gain.SetValue(float(settings["gain"]))

    # Update pixel format
    if "pixel_format" in settings:
        manager.camera.PixelFormat.SetValue(settings["pixel_format"])

    return {"success": True, "message": "Settings updated"}

@app.get("/")
async def root():
    return {"message": "Basler Camera Server", "pypylon_available": PYPYLON_AVAILABLE}

@app.get("/camera/{camera_id}/status")
async def get_camera_status(camera_id: str):
    """Get current camera status for a specific camera"""
    return _build_status_response(camera_id)


@app.get("/camera/status")
async def get_default_camera_status():
    """Get current status for the default camera"""
    return _build_status_response(DEFAULT_CAMERA_ID)

@app.post("/camera/{camera_id}/initialize")
async def initialize_camera_for_id(camera_id: str, config: CameraConfig):
    """Initialize specific camera with given configuration"""
    return _initialize_camera(camera_id, config)


@app.post("/camera/initialize")
async def initialize_camera(config: CameraConfig):
    """Initialize default camera with given configuration"""
    return _initialize_camera(DEFAULT_CAMERA_ID, config)

@app.post("/camera/start")
async def start_camera():
    """Start camera capturing"""
    return _start_camera(DEFAULT_CAMERA_ID)


@app.post("/camera/{camera_id}/start")
async def start_camera_for_id(camera_id: str):
    """Start capturing for a specific camera"""
    return _start_camera(camera_id)

@app.post("/camera/stop")
async def stop_camera():
    """Stop camera capturing"""
    return _stop_camera(DEFAULT_CAMERA_ID)


@app.post("/camera/{camera_id}/stop")
async def stop_camera_for_id(camera_id: str):
    """Stop capturing for a specific camera"""
    return _stop_camera(camera_id)

@app.get("/camera/frame")
async def get_frame():
    """Get a single frame as base64 encoded image"""
    return await get_frame_for_camera(DEFAULT_CAMERA_ID)


@app.get("/camera/{camera_id}/frame")
async def get_frame_for_camera(camera_id: str):
    """Get a single frame as base64 encoded image for a specific camera"""
    manager = camera_registry.get_manager(camera_id, create=False)
    if not manager:
        raise HTTPException(status_code=404, detail="Camera not initialized")

    frame = manager.grab_frame()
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

async def _camera_stream_handler(websocket: WebSocket, camera_id: Optional[str]):
    """Internal helper to stream frames over WebSocket for a specific camera"""
    await websocket.accept()
    manager = camera_registry.get_manager(camera_id, create=False)

    if not manager:
        await websocket.send_json({
            "type": "error",
            "message": "Camera not initialized"
        })
        await websocket.close(code=1008)
        return

    try:
        while True:
            frame = manager.grab_frame()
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
        await websocket.close(code=1011)


@app.websocket("/camera/{camera_id}/stream")
async def camera_stream_for_id(websocket: WebSocket, camera_id: str):
    """WebSocket endpoint for real-time streaming for a specific camera"""
    await _camera_stream_handler(websocket, camera_id)


@app.websocket("/camera/stream")
async def camera_stream(websocket: WebSocket):
    """WebSocket endpoint for real-time streaming of the default camera"""
    await _camera_stream_handler(websocket, DEFAULT_CAMERA_ID)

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

@app.post("/camera/{camera_id}/settings")
async def update_camera_settings_for_camera(camera_id: str, settings: Dict[str, Any]):
    """Update camera settings like exposure time, gain, etc."""
    try:
        payload = {k: v for k, v in settings.items() if k != "camera_id"}
        return _apply_camera_settings(camera_id, payload)
    except Exception as e:
        logger.error(f"Failed to update settings for camera {camera_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/camera/settings")
async def update_camera_settings(settings: Dict[str, Any]):
    """Update settings for the default camera (camera_id can be provided in payload)"""
    camera_id = settings.get("camera_id") or DEFAULT_CAMERA_ID
    try:
        payload = {k: v for k, v in settings.items() if k != "camera_id"}
        return _apply_camera_settings(camera_id, payload)
    except Exception as e:
        logger.error(f"Failed to update settings for camera {camera_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Alignment API endpoints
@app.get("/alignment/methods")
async def get_alignment_methods():
    """Get available alignment detection methods"""
    return {
        "methods": [
            {
                "id": "orb",
                "name": "ORB Feature Matching",
                "description": "Fast ORB feature detection and matching"
            },
            {
                "id": "sift",
                "name": "SIFT Feature Matching", 
                "description": "Scale-Invariant Feature Transform"
            },
            {
                "id": "template",
                "name": "Template Matching",
                "description": "OpenCV template matching"
            },
            {
                "id": "hybrid",
                "name": "Hybrid Method",
                "description": "Combination of ORB and template matching"
            }
        ]
    }

@app.get("/alignment/templates")
async def get_templates():
    """Get list of available templates"""
    if not ALIGNMENT_AVAILABLE:
        return []
    
    try:
        template_ids = list(alignment_detector.master_templates.keys())
        return template_ids
    except Exception as e:
        logger.error(f"Failed to get templates: {e}")
        return []

@app.get("/alignment/template/{template_id}")
async def get_template(template_id: str):
    """Get a specific template image"""
    if not ALIGNMENT_AVAILABLE:
        raise HTTPException(status_code=503, detail="Alignment algorithm not available")
    
    try:
        if template_id not in alignment_detector.master_templates:
            raise HTTPException(status_code=404, detail="Template not found")
        
        template = alignment_detector.master_templates[template_id]
        
        # Convert image to base64
        import base64
        _, buffer = cv2.imencode('.jpg', template.image)
        image_base64 = base64.b64encode(buffer).decode('utf-8')
        
        return {
            "template_id": template_id,
            "image_data": image_base64,
            "metadata": template.metadata,
            "created_at": template.created_at
        }
        
    except HTTPException:
        # Re-raise HTTP exceptions (like 404) as-is
        raise
    except Exception as e:
        logger.error(f"Failed to get template {template_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/alignment/template")
async def add_template(template_data: Dict[str, Any]):
    """Add a new template"""
    if not ALIGNMENT_AVAILABLE:
        raise HTTPException(status_code=503, detail="Alignment algorithm not available")
    
    try:
        template_id = template_data.get("template_id")
        image_data = template_data.get("image_data")
        metadata = template_data.get("metadata", {})
        
        if not template_id or not image_data:
            raise HTTPException(status_code=400, detail="template_id and image_data are required")
        
        # Decode base64 image
        import base64
        image_bytes = base64.b64decode(image_data)
        nparr = np.frombuffer(image_bytes, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if image is None:
            raise HTTPException(status_code=400, detail="Invalid image data")
        
        # Add template to detector
        success = alignment_detector.add_master_template(template_id, image, metadata)
        
        if success:
            return {"success": True, "message": f"Template {template_id} added successfully"}
        else:
            raise HTTPException(status_code=500, detail="Failed to add template")
            
    except Exception as e:
        logger.error(f"Failed to add template: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/alignment/detect")
async def detect_alignment(request: Dict[str, Any]):
    """Perform alignment detection"""
    if not ALIGNMENT_AVAILABLE:
        return {
            "success": False,
            "percent_match": 0.0,
            "confidence": 0.0,
            "method_used": "none",
            "position_offset": [0.0, 0.0],
            "rotation_offset": 0.0,
            "scale_factor": 1.0,
            "instructions": {},
            "keypoints_matched": 0,
            "processing_time": 0.0,
            "timestamp": str(time.time()),
            "error": "Alignment algorithm not available"
        }
    
    try:
        template_id = request.get("template_id")
        method = request.get("method", "hybrid")  # Default to hybrid method

        if not template_id:
            raise HTTPException(status_code=400, detail="template_id is required")

        camera_id = request.get("camera_id") or DEFAULT_CAMERA_ID
        manager = camera_registry.get_manager(camera_id, create=False)
        if not manager:
            raise HTTPException(status_code=404, detail=f"Camera '{camera_id}' not initialized")

        logger.info(f"Starting alignment detection for template {template_id} using method {method} on camera {camera_id}")

        # Get current camera frame
        frame = manager.grab_frame()
        if frame is None:
            raise HTTPException(status_code=404, detail="No camera frame available")

        # Map method string to enum
        method_map = {
            "template": AlignmentMethod.TEMPLATE_MATCHING,
            "ecc": AlignmentMethod.ECC_ALIGNMENT,
            "hybrid": AlignmentMethod.HYBRID,
            "orb": AlignmentMethod.HYBRID,  # ORB is part of hybrid method
            "sift": AlignmentMethod.HYBRID  # SIFT is part of hybrid method
        }
        method_enum = method_map.get(method.lower(), AlignmentMethod.HYBRID)
        
        result = alignment_detector.detect_alignment(frame, template_id, method_enum)
        
        if result is None:
            logger.warning(f"No alignment detected for template {template_id} using method {method} - check template quality or try different method")
            return {
                "success": False,
                "percent_match": 0.0,
                "confidence": 0.0,
                "method_used": str(method),
                "position_offset": [0.0, 0.0],
                "rotation_offset": 0.0,
                "scale_factor": 1.0,
                "instructions": {},
                "keypoints_matched": 0,
                "processing_time": 0.0,
                "timestamp": str(time.time()),
                "error": "No alignment detected"
            }
        
        # Round numeric values to 2 decimal places
        response = {
            "success": bool(result.success),
            "percent_match": round(float(result.percent_match), 2),
            "confidence": round(float(result.confidence), 2),
            "method_used": str(result.method_used),
            "position_offset": [round(float(result.position_offset[0]), 2), round(float(result.position_offset[1]), 2)],
            "rotation_offset": round(float(result.rotation_offset), 2),
            "scale_factor": round(float(result.scale_factor), 2),
            "instructions": {k: round(float(v), 2) for k, v in result.instructions.items()},
            "keypoints_matched": int(result.keypoints_matched),
            "processing_time": round(float(result.processing_time), 2),
            "timestamp": str(result.timestamp)
        }
        
        logger.info(f"Alignment detection completed: {response['success']}, match: {response['percent_match']}%, method: {response['method_used']}, "
                   f"position: {response['position_offset']}, rotation: {response['rotation_offset']}°, scale: {response['scale_factor']}, "
                   f"keypoints: {response['keypoints_matched']}, processing_time: {response['processing_time']}ms")
        return response
        
    except Exception as e:
        logger.error(f"Alignment detection failed for template {request.get('template_id', 'unknown')}: {e}")
        return {
            "success": False,
            "percent_match": 0.0,
            "confidence": 0.0,
            "method_used": str(request.get("method", "unknown")),
            "position_offset": [0.0, 0.0],
            "rotation_offset": 0.0,
            "scale_factor": 1.0,
            "instructions": {},
            "keypoints_matched": 0,
            "processing_time": 0.0,
            "timestamp": str(time.time()),
            "error": str(e)
        }

@app.on_event("shutdown")
async def shutdown_event():
    """Clean up on server shutdown"""
    camera_registry.dispose_all()

if __name__ == "__main__":
    uvicorn.run(
        "camera_server:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
