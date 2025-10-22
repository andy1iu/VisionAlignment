#!/usr/bin/env python3
"""
Region Calibration Server - Web interface for 4-point calibration alignment
"""

from flask import Flask, render_template, request, jsonify, send_from_directory
from flask_cors import CORS
import cv2
import numpy as np
import base64
import io
from PIL import Image
import logging
from alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod
import os
from datetime import datetime
from typing import Any, Dict, Optional
import requests
import threading
import time

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def convert_numpy_types(obj: Any) -> Any:
    """
    Recursively convert numpy types to Python native types for JSON serialization

    Args:
        obj: Object that may contain numpy types

    Returns:
        Object with all numpy types converted to Python native types
    """
    if isinstance(obj, np.bool_):
        return bool(obj)
    elif isinstance(obj, (np.integer, np.int8, np.int16, np.int32, np.int64,
                          np.uint8, np.uint16, np.uint32, np.uint64)):
        return int(obj)
    elif isinstance(obj, (np.floating, np.float16, np.float32, np.float64)):
        return float(obj)
    elif isinstance(obj, np.ndarray):
        return obj.tolist()
    elif isinstance(obj, dict):
        return {key: convert_numpy_types(value) for key, value in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [convert_numpy_types(item) for item in obj]
    else:
        return obj

# Initialize Flask app
app = Flask(__name__)
CORS(app)

# Initialize alignment detector
detector = AdvancedAlignmentDetector()

# Store calibration state
calibration_state = {
    "has_template": False,
    "template_id": None,
    "calibration_points": None,
    "master_image": None
}

# Camera stream state
camera_state = {
    "stream_url": None,
    "video_capture": None,
    "stream_active": False,
    "latest_frame": None,
    "frame_lock": threading.Lock(),
    "stream_thread": None,
    "stream_handler": None,  # 'opencv' or 'mjpeg'
    "mjpeg_response": None,
    "mjpeg_iterator": None,
    "mjpeg_buffer": bytearray()
}


def base64_to_image(base64_string):
    """Convert base64 string to OpenCV image"""
    try:
        # Remove header if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]

        # Decode base64
        img_data = base64.b64decode(base64_string)

        # Convert to numpy array
        nparr = np.frombuffer(img_data, np.uint8)

        # Decode image
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        return img
    except Exception as e:
        logger.error(f"Failed to decode base64 image: {e}")
        return None


def image_to_base64(image):
    """Convert OpenCV image to base64 string"""
    try:
        # Encode image to JPEG
        _, buffer = cv2.imencode('.jpg', image)

        # Convert to base64
        img_base64 = base64.b64encode(buffer).decode('utf-8')

        return f"data:image/jpeg;base64,{img_base64}"
    except Exception as e:
        logger.error(f"Failed to encode image to base64: {e}")
        return None


def _open_rtsp_stream(url: str, transport: str = "udp") -> bool:
    """Open RTSP stream with OpenCV"""
    try:
        os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = f"rtsp_transport;{transport}"
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        if cap and cap.isOpened():
            camera_state["video_capture"] = cap
            return True
        if cap:
            cap.release()
        return False
    except Exception as e:
        logger.error(f"Failed to open RTSP stream via {transport}: {e}")
        return False


def _open_mjpeg_stream(url: str) -> bool:
    """Open MJPEG stream with requests"""
    try:
        if camera_state["mjpeg_response"]:
            camera_state["mjpeg_response"].close()
        camera_state["mjpeg_response"] = requests.get(url, stream=True, timeout=5)
        if camera_state["mjpeg_response"].status_code != 200:
            raise Exception(f"HTTP {camera_state['mjpeg_response'].status_code}")
        camera_state["mjpeg_iterator"] = camera_state["mjpeg_response"].iter_content(chunk_size=1024)
        camera_state["mjpeg_buffer"] = bytearray()
        return True
    except Exception as e:
        logger.error(f"Failed to open MJPEG stream: {e}")
        if camera_state["mjpeg_response"]:
            camera_state["mjpeg_response"].close()
        camera_state["mjpeg_response"] = None
        camera_state["mjpeg_iterator"] = None
        camera_state["mjpeg_buffer"] = bytearray()
        return False


def _close_mjpeg_stream():
    """Close MJPEG stream"""
    if camera_state["mjpeg_response"]:
        try:
            camera_state["mjpeg_response"].close()
        except Exception:
            pass
    camera_state["mjpeg_response"] = None
    camera_state["mjpeg_iterator"] = None
    camera_state["mjpeg_buffer"] = bytearray()


def _read_mjpeg_frame() -> Optional[np.ndarray]:
    """Read a frame from MJPEG stream"""
    if not camera_state["mjpeg_iterator"]:
        if not _open_mjpeg_stream(camera_state["stream_url"]):
            return None

    try:
        for chunk in camera_state["mjpeg_iterator"]:
            camera_state["mjpeg_buffer"].extend(chunk)

            start = camera_state["mjpeg_buffer"].find(b'\xff\xd8')
            end = camera_state["mjpeg_buffer"].find(b'\xff\xd9')

            if start != -1 and end != -1 and end > start:
                jpg_bytes = camera_state["mjpeg_buffer"][start:end + 2]
                camera_state["mjpeg_buffer"] = camera_state["mjpeg_buffer"][end + 2:]
                np_bytes = np.frombuffer(jpg_bytes, dtype=np.uint8)
                frame = cv2.imdecode(np_bytes, cv2.IMREAD_COLOR)
                if frame is not None:
                    return frame

        logger.error("MJPEG stream ended unexpectedly")
        _close_mjpeg_stream()
        return None
    except Exception as e:
        logger.error(f"Error reading MJPEG stream: {e}")
        _close_mjpeg_stream()
        return None


def _stream_reader_thread():
    """Background thread to read frames from OpenCV stream"""
    while camera_state["stream_active"]:
        if not camera_state["video_capture"]:
            time.sleep(0.1)
            continue

        ret, frame = camera_state["video_capture"].read()
        if ret and frame is not None:
            # Rotate frame 90 degrees clockwise for vertical orientation
            frame = cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
            with camera_state["frame_lock"]:
                camera_state["latest_frame"] = frame
        else:
            logger.warning("Stream frame grab failed")
            time.sleep(0.1)

    logger.info("Stream reader thread exiting")


def _start_stream_thread():
    """Start the stream reader thread"""
    if camera_state["stream_thread"] and camera_state["stream_thread"].is_alive():
        return

    camera_state["latest_frame"] = None
    camera_state["stream_thread"] = threading.Thread(target=_stream_reader_thread, daemon=True)
    camera_state["stream_thread"].start()


def _stop_stream_thread():
    """Stop the stream reader thread"""
    if camera_state["stream_thread"] and camera_state["stream_thread"].is_alive():
        camera_state["stream_thread"].join(timeout=1.0)
    camera_state["stream_thread"] = None
    with camera_state["frame_lock"]:
        camera_state["latest_frame"] = None


@app.route('/')
def index():
    """Serve the main UI page"""
    return render_template('region_calibration.html')


@app.route('/api/calibrate', methods=['POST'])
def calibrate():
    """
    Calibrate with 4 corner points

    Expected JSON:
    {
        "image": "base64_encoded_image",
        "points": [[x1, y1], [x2, y2], [x3, y3], [x4, y4]]
    }
    """
    try:
        data = request.json

        # Decode image
        image = base64_to_image(data['image'])
        if image is None:
            return jsonify({"success": False, "error": "Failed to decode image"}), 400

        # Get calibration points
        points = np.array(data['points'], dtype=np.float32)

        if points.shape != (4, 2):
            return jsonify({
                "success": False,
                "error": f"Expected 4 points, got {points.shape}"
            }), 400

        # Add calibration template
        template_id = "master_" + datetime.now().strftime("%Y%m%d_%H%M%S")
        success = detector.add_calibration_template(
            template_id=template_id,
            image=image,
            calibration_points=points,
            metadata={
                "created": datetime.now().isoformat(),
                "image_size": image.shape[:2]
            }
        )

        if success:
            # Store calibration state
            calibration_state["has_template"] = True
            calibration_state["template_id"] = template_id
            calibration_state["calibration_points"] = points.tolist()
            calibration_state["master_image"] = image

            # Get master quality metrics
            template = detector.master_templates[template_id]
            master_quality = template.metadata.get("master_quality", {})

            logger.info(f"Calibration successful: {template_id}")

            return jsonify({
                "success": True,
                "template_id": template_id,
                "master_quality": master_quality,
                "roi_size": template.metadata.get("roi_size", [0, 0]),
                "message": "Calibration successful! Ready for alignment detection."
            })
        else:
            return jsonify({
                "success": False,
                "error": "Failed to add calibration template"
            }), 500

    except Exception as e:
        logger.error(f"Calibration failed: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@app.route('/api/detect_alignment', methods=['POST'])
def detect_alignment():
    """
    Detect alignment in current image

    Expected JSON:
    {
        "image": "base64_encoded_image"
    }
    """
    try:
        if not calibration_state["has_template"]:
            return jsonify({
                "success": False,
                "error": "No calibration template found. Please calibrate first."
            }), 400

        data = request.json

        # Decode image
        image = base64_to_image(data['image'])
        if image is None:
            return jsonify({"success": False, "error": "Failed to decode image"}), 400

        # Detect alignment
        template_id = calibration_state["template_id"]
        logger.info(f"Detecting alignment for template: {template_id}")
        logger.info(f"Image shape: {image.shape}")

        result = detector.detect_alignment(
            image=image,
            template_id=template_id,
            method=AlignmentMethod.REGION_CALIBRATION
        )

        if result is None:
            logger.error("Alignment detection returned None")
            return jsonify({
                "success": False,
                "error": "Alignment detection failed. Ensure the object is visible."
            }), 400

        logger.info(f"Alignment result: success={result.success}, match={result.percent_match:.1f}%")

        # Prepare response with all numpy types converted
        response = {
            "success": result.success,
            "percent_match": result.percent_match,
            "confidence": result.confidence,
            "position_offset": {
                "x": result.position_offset[0],
                "y": result.position_offset[1]
            },
            "rotation_offset": result.rotation_offset,
            "scale_factor": result.scale_factor,
            "instructions": result.instructions,
            "keypoints_matched": result.keypoints_matched,
            "processing_time": result.processing_time,
            "lighting_offset": result.lighting_offset or {}
        }
        
        # Convert all numpy types recursively
        response = convert_numpy_types(response)
        
        # Add calibration center for arrow visualization
        if calibration_state["calibration_points"] is not None:
            # Convert to numpy array if it's a list
            points = np.array(calibration_state["calibration_points"])
            center_x = float(np.mean(points[:, 0]))
            center_y = float(np.mean(points[:, 1]))
            response["calibration_center"] = {"x": center_x, "y": center_y}
            
            # Add current object center (calibration center + offset)
            current_x = center_x + response["position_offset"]["x"]
            current_y = center_y + response["position_offset"]["y"]
            response["current_center"] = {"x": current_x, "y": current_y}

        logger.info(
            f"Alignment detected: match={result.percent_match:.1f}%, "
            f"status={response.get('lighting_offset', {}).get('region_status', 'N/A')}"
        )

        return jsonify(response)

    except Exception as e:
        logger.error(f"Alignment detection failed: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@app.route('/api/reset', methods=['POST'])
def reset_calibration():
    """Reset calibration state"""
    try:
        calibration_state["has_template"] = False
        calibration_state["template_id"] = None
        calibration_state["calibration_points"] = None
        calibration_state["master_image"] = None

        logger.info("Calibration reset")

        return jsonify({
            "success": True,
            "message": "Calibration reset successfully"
        })

    except Exception as e:
        logger.error(f"Reset failed: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@app.route('/api/camera/connect', methods=['POST'])
def connect_camera():
    """
    Connect to a camera stream

    Expected JSON:
    {
        "stream_url": "http://192.168.x.x:8080/video"
    }
    """
    try:
        data = request.json
        stream_url = data.get('stream_url')

        if not stream_url:
            return jsonify({
                "success": False,
                "error": "stream_url is required"
            }), 400

        # Stop any existing stream
        _stop_camera_stream()

        camera_state["stream_url"] = stream_url
        camera_state["stream_handler"] = None

        # Try OpenCV first (works for RTSP and some HTTP streams)
        if _open_rtsp_stream(stream_url, "udp") or _open_rtsp_stream(stream_url, "tcp"):
            camera_state["stream_handler"] = "opencv"
            camera_state["stream_active"] = True
            _start_stream_thread()
            logger.info(f"Connected to camera stream via OpenCV: {stream_url}")
            return jsonify({
                "success": True,
                "handler": "opencv",
                "message": "Camera stream connected successfully"
            })

        # Fallback to MJPEG parsing for HTTP streams
        if stream_url.startswith("http://") or stream_url.startswith("https://"):
            if _open_mjpeg_stream(stream_url):
                camera_state["stream_handler"] = "mjpeg"
                camera_state["stream_active"] = True
                logger.info(f"Connected to camera stream via MJPEG: {stream_url}")
                return jsonify({
                    "success": True,
                    "handler": "mjpeg",
                    "message": "Camera stream connected successfully"
                })

        return jsonify({
            "success": False,
            "error": f"Failed to connect to stream: {stream_url}"
        }), 500

    except Exception as e:
        logger.error(f"Camera connection failed: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@app.route('/api/camera/disconnect', methods=['POST'])
def disconnect_camera():
    """Disconnect from camera stream"""
    try:
        _stop_camera_stream()
        return jsonify({
            "success": True,
            "message": "Camera stream disconnected"
        })
    except Exception as e:
        logger.error(f"Camera disconnection failed: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@app.route('/api/camera/frame', methods=['GET'])
def get_camera_frame():
    """Get latest frame from camera stream"""
    try:
        if not camera_state["stream_active"]:
            return jsonify({
                "success": False,
                "error": "No active camera stream"
            }), 400

        frame = None

        if camera_state["stream_handler"] == "opencv":
            with camera_state["frame_lock"]:
                if camera_state["latest_frame"] is not None:
                    frame = camera_state["latest_frame"].copy()
        elif camera_state["stream_handler"] == "mjpeg":
            frame = _read_mjpeg_frame()
            # Rotate frame for consistency
            if frame is not None:
                frame = cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)

        if frame is None:
            return jsonify({
                "success": False,
                "error": "No frame available"
            }), 404

        # Encode frame to base64
        frame_base64 = image_to_base64(frame)

        return jsonify({
            "success": True,
            "frame": frame_base64,
            "width": frame.shape[1],
            "height": frame.shape[0]
        })

    except Exception as e:
        logger.error(f"Failed to get camera frame: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


def _stop_camera_stream():
    """Stop and clean up camera stream"""
    camera_state["stream_active"] = False
    _stop_stream_thread()

    if camera_state["video_capture"]:
        camera_state["video_capture"].release()
        camera_state["video_capture"] = None

    _close_mjpeg_stream()

    camera_state["stream_url"] = None
    camera_state["stream_handler"] = None


@app.route('/api/status', methods=['GET'])
def get_status():
    """Get current calibration status"""
    return jsonify({
        "has_template": calibration_state["has_template"],
        "template_id": calibration_state["template_id"],
        "points_count": len(calibration_state["calibration_points"]) if calibration_state["calibration_points"] else 0,
        "camera_connected": camera_state["stream_active"],
        "camera_url": camera_state["stream_url"]
    })


if __name__ == '__main__':
    # Create templates directory if it doesn't exist
    os.makedirs('templates', exist_ok=True)
    os.makedirs('static', exist_ok=True)

    logger.info("Starting Region Calibration Server...")
    logger.info("Access the UI at: http://localhost:5001")

    app.run(host='0.0.0.0', port=5001, debug=True, threaded=True)
