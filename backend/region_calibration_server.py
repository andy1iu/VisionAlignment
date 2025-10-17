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
from typing import Any, Dict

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
    elif isinstance(obj, (np.int_, np.intc, np.intp, np.int8, np.int16, np.int32, np.int64,
                          np.uint8, np.uint16, np.uint32, np.uint64)):
        return int(obj)
    elif isinstance(obj, (np.float_, np.float16, np.float32, np.float64)):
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
        result = detector.detect_alignment(
            image=image,
            template_id=template_id,
            method=AlignmentMethod.REGION_CALIBRATION
        )

        if result is None:
            return jsonify({
                "success": False,
                "error": "Alignment detection failed. Ensure the object is visible."
            }), 400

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


@app.route('/api/status', methods=['GET'])
def get_status():
    """Get current calibration status"""
    return jsonify({
        "has_template": calibration_state["has_template"],
        "template_id": calibration_state["template_id"],
        "points_count": len(calibration_state["calibration_points"]) if calibration_state["calibration_points"] else 0
    })


if __name__ == '__main__':
    # Create templates directory if it doesn't exist
    os.makedirs('templates', exist_ok=True)
    os.makedirs('static', exist_ok=True)

    logger.info("Starting Region Calibration Server...")
    logger.info("Access the UI at: http://localhost:5001")

    app.run(host='0.0.0.0', port=5001, debug=True, threaded=True)
