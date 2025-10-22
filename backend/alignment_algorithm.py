#!/usr/bin/env python3
"""
Advanced Computer Vision Alignment Algorithm for Manufacturing
Combines multiple CV techniques for robust industrial alignment detection
"""

import cv2
import numpy as np
import logging
from typing import Dict, List, Tuple, Optional, Any
from dataclasses import dataclass
from enum import Enum
import json
import os
from pathlib import Path
import math

# Configure logging
logger = logging.getLogger(__name__)


class AlignmentMethod(Enum):
    """Available alignment detection methods"""
    TEMPLATE_MATCHING = "template_matching"
    HYBRID = "hybrid"
    ECC_ALIGNMENT = "ecc_alignment"
    REGION_CALIBRATION = "region_calibration"


@dataclass
class AlignmentResult:
    """Result of alignment detection"""
    success: bool
    percent_match: float
    confidence: float
    method_used: str
    position_offset: Tuple[float, float]  # (x, y) offset in pixels
    rotation_offset: float  # degrees
    scale_factor: float
    instructions: Dict[str, float]
    keypoints_matched: int
    processing_time: float
    timestamp: str
    # brightness, contrast, saturation, clipping
    lighting_offset: Optional[Dict[str, float]] = None


@dataclass
class MasterTemplate:
    """Master template for alignment reference"""
    template_id: str
    # Preprocessed image (with histogram equalization for feature detection)
    image: np.ndarray
    # Raw grayscale image (without histogram equalization for ECC)
    raw_image: np.ndarray
    features: Dict[str, Any]
    metadata: Dict[str, Any]
    created_at: str
    # 4 corner points for region calibration
    calibration_points: Optional[np.ndarray] = None
    # Extracted ROI from calibration
    calibration_roi: Optional[np.ndarray] = None


class AdvancedAlignmentDetector:
    """
    Advanced alignment detector combining multiple CV techniques
    for robust industrial alignment detection
    """

    def __init__(self, config: Optional[Dict] = None):
        self.config = config or self._get_default_config()
        self.master_templates: Dict[str, MasterTemplate] = {}
        self.sift_detector = cv2.SIFT_create()
        self.orb_detector = cv2.ORB_create(nfeatures=1000)
        self.matcher = cv2.BFMatcher()
        self._recent_bounding_boxes: Dict[str, Dict[str, Any]] = {}

        # Initialize feature detectors
        self._initialize_detectors()

    def _get_default_config(self) -> Dict:
        """Get default configuration parameters"""
        return {
            "template_matching": {
                "methods": [cv2.TM_CCOEFF_NORMED, cv2.TM_CCORR_NORMED],
                "scale_range": (0.8, 1.2),
                "scale_steps": 5,
                "rotation_range": (-45, 45),
                "rotation_steps": 91,
                "min_threshold": 0.5
            },
            "ecc": {
                "motion": cv2.MOTION_EUCLIDEAN,
                "max_iterations": 100,
                "epsilon": 1e-6,
                "pre_blur_kernel": (5, 5),
                "gauss_filter_size": 5,
                "min_correlation": 0.5,
                "selection_tolerance": 0.015,
                "rotation_preference_weight": 0.05,
                "rotation_preference_limit": 60.0
            },
            "sift": {
                "max_features": 500,
                "contrast_threshold": 0.02,
                "edge_threshold": 6,
                "sigma": 1.6,
                "min_match_count": 6,
                "ratio_threshold": 0.7
            },
            "harris": {
                "block_size": 2,
                "ksize": 3,
                "k": 0.04,
                "threshold": 0.01,
                "min_distance": 10
            },
            "orb": {
                "nfeatures": 500,
                "scale_factor": 1.2,
                "nlevels": 8,
                "edge_threshold": 31,
                "min_match_count": 10
            },
            "hybrid": {
                "weights": {
                    "ecc_alignment": 0.7,
                    "template_matching": 0.3
                },
                "min_confidence": 0.5
            },
            "bounding_box": {
                "canny_low": 60,
                "canny_high": 180,
                "gaussian_blur": (5, 5),
                "min_contour_area": 500.0,
                "area_ratio_range": (0.7, 1.3),
                "preferred_area_ratio_range": (0.8, 1.2),
                "aspect_ratio_tolerance": 0.25,
                "angle_stability_threshold": 5.0,
                "confidence_threshold": 0.6,
                "log_level": logging.INFO
            },
            "movement": {
                "pixel_to_mm": 0.146,
                "pixel_deadzone": 0.5,
                "rotation_deadzone": 0.2,
                "scale_deadzone": 0.03,  # 3% deadzone to account for calibration variance
                "move_closer_gain": 50.0,
                "translation_max": 200.0,
                "rotation_max": 45.0,
                "move_closer_max": 100.0
            },
            "alignment_quality": {
                # Thresholds for calculating percent_match in region calibration
                # Using exponential decay for smooth, unbounded degradation
                # Increased sigmas for gentler slopes (tolerates small perturbations better)
                "position_sigma_pixels": 50.0,          # Position std dev (gentler: 95% at 11px, 90% at 16px)
                "rotation_sigma_degrees": 10.0,         # Rotation std dev (gentler: 95% at 5°, 90% at 6.6°)
                "scale_sigma": 0.06,                    # Scale std dev (gentler: 95% at 3%, 90% at 4%)
                "lighting_sigma_percent": 30.0,         # Lighting deviation std dev (gentler: 95% at 15%, 90% at 20%)
                "position_weight": 0.37,                # Weight for position quality (reduced for lighting)
                "rotation_weight": 0.37,                # Weight for rotation quality (reduced for lighting)
                "scale_weight": 0.10,                   # Weight for scale quality
                "lighting_weight": 0.07,                # Weight for image quality metrics (increased from 3% to 7%)
                "feature_weight": 0.05,                 # Weight for feature matching quality
                "boundary_weight": 0.04,                # Weight for boundary quality
                "success_threshold": 80.0,              # Minimum percent_match for success
                "outside_threshold": 70.0,              # Below this, status becomes OUTSIDE
                "use_exponential_decay": True           # Use exponential instead of linear
            }
        }

    def _initialize_detectors(self):
        """Initialize feature detectors with configuration"""
        sift_config = self.config["sift"]
        self.sift_detector = cv2.SIFT_create(
            nfeatures=sift_config["max_features"],
            contrastThreshold=sift_config["contrast_threshold"],
            edgeThreshold=sift_config["edge_threshold"],
            sigma=sift_config["sigma"]
        )

        orb_config = self.config["orb"]
        self.orb_detector = cv2.ORB_create(
            nfeatures=orb_config["nfeatures"],
            scaleFactor=orb_config["scale_factor"],
            nlevels=orb_config["nlevels"],
            edgeThreshold=orb_config["edge_threshold"]
        )

    def add_master_template(self, template_id: str, image: np.ndarray,
                            metadata: Optional[Dict] = None) -> bool:
        """
        Add a master template for alignment reference

        Args:
            template_id: Unique identifier for the template
            image: Template image (BGR format)
            metadata: Optional metadata about the template

        Returns:
            True if template was added successfully
        """
        try:
            # Store raw grayscale image (no histogram equalization) for ECC alignment
            if len(image.shape) == 3:
                raw_gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                raw_gray = image.copy()

            # Preprocess template image (with histogram equalization) for feature detection
            processed_image = self._preprocess_image(image)

            # Extract features for all methods
            features = self._extract_all_features(processed_image)

            # Build template metadata with bounding box information for reuse
            template_metadata = dict(metadata or {})
            
            # Calculate master image quality metrics
            template_metadata["master_quality"] = self._calculate_image_quality(raw_gray)
            
            bounding_box = self._compute_template_bounding_box(raw_gray)
            if bounding_box:
                template_metadata["bounding_box"] = bounding_box
                logger.log(
                    self.config["bounding_box"].get("log_level", logging.INFO),
                    (
                        f"Template {template_id} bounding box: "
                        f"angle={bounding_box['angle']:.2f}°, "
                        f"area={bounding_box['area']:.1f}, "
                        f"aspect={bounding_box.get('aspect_ratio', 0.0):.3f}"
                    ),
                )
            else:
                logger.warning(
                    f"Failed to compute bounding box for template {template_id}")

            # Create master template
            master_template = MasterTemplate(
                template_id=template_id,
                image=processed_image,
                raw_image=raw_gray,
                features=features,
                metadata=template_metadata,
                created_at=str(np.datetime64('now'))
            )

            self.master_templates[template_id] = master_template
            logger.info(f"Added master template: {template_id}")
            return True

        except Exception as e:
            logger.error(f"Failed to add master template {template_id}: {e}")
            return False

    def add_calibration_template(self, template_id: str, image: np.ndarray,
                                 calibration_points: np.ndarray,
                                 metadata: Optional[Dict] = None) -> bool:
        """
        Add a calibration template using 4-point region selection

        Args:
            template_id: Unique identifier for the template
            image: Template image (BGR format)
            calibration_points: 4 corner points [top-left, top-right, bottom-right, bottom-left]
                              as numpy array of shape (4, 2)
            metadata: Optional metadata about the template

        Returns:
            True if template was added successfully
        """
        try:
            if calibration_points.shape != (4, 2):
                logger.error(
                    f"Calibration points must be shape (4, 2), got {calibration_points.shape}")
                return False

            # Store raw image
            if len(image.shape) == 3:
                raw_image = image.copy()
                raw_gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                raw_gray = image.copy()
                raw_image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)

            # Extract ROI using perspective transform
            # Order: top-left, top-right, bottom-right, bottom-left
            pts = calibration_points.astype(np.float32)

            # Calculate width and height of ROI
            width_top = np.linalg.norm(pts[1] - pts[0])
            width_bottom = np.linalg.norm(pts[2] - pts[3])
            width = int(max(width_top, width_bottom))

            height_left = np.linalg.norm(pts[3] - pts[0])
            height_right = np.linalg.norm(pts[2] - pts[1])
            height = int(max(height_left, height_right))

            # Destination points for perspective transform
            dst_pts = np.array([
                [0, 0],
                [width - 1, 0],
                [width - 1, height - 1],
                [0, height - 1]
            ], dtype=np.float32)

            # Get perspective transform matrix
            transform_matrix = cv2.getPerspectiveTransform(pts, dst_pts)

            # Extract ROI from both color and grayscale
            calibration_roi_color = cv2.warpPerspective(
                raw_image, transform_matrix, (width, height))
            calibration_roi_gray = cv2.warpPerspective(
                raw_gray, transform_matrix, (width, height))

            # Preprocess for feature detection
            processed_image = self._preprocess_image(calibration_roi_color)

            # Extract features
            features = self._extract_all_features(processed_image)

            # Calculate master image quality metrics
            template_metadata = dict(metadata or {})
            template_metadata["master_quality"] = self._calculate_image_quality(
                calibration_roi_gray)
            template_metadata["calibration_points"] = calibration_points.tolist()
            template_metadata["roi_size"] = (width, height)

            # Store the calibration center (center of the 4 points in original image)
            calibration_center = np.mean(calibration_points, axis=0)
            template_metadata["calibration_center"] = calibration_center.tolist()

            # Create master template
            master_template = MasterTemplate(
                template_id=template_id,
                image=processed_image,
                raw_image=calibration_roi_gray,
                features=features,
                metadata=template_metadata,
                created_at=str(np.datetime64('now')),
                calibration_points=calibration_points,
                calibration_roi=calibration_roi_color
            )

            self.master_templates[template_id] = master_template
            logger.info(
                f"Added calibration template: {template_id} with 4 points, ROI size: {width}x{height}")
            return True

        except Exception as e:
            logger.error(
                f"Failed to add calibration template {template_id}: {e}")
            return False

    def detect_alignment(self, image: np.ndarray, template_id: str,
                         method: AlignmentMethod = AlignmentMethod.HYBRID) -> Optional[AlignmentResult]:
        """
        Detect alignment between input image and master template

        Args:
            image: Input image to analyze (BGR format)
            template_id: ID of the master template to match against
            method: Alignment detection method to use

        Returns:
            AlignmentResult or None if detection failed
        """
        if template_id not in self.master_templates:
            logger.error(f"Template {template_id} not found")
            return None

        start_time = cv2.getTickCount()

        try:
            master_template = self.master_templates[template_id]

            if method is None:
                method = AlignmentMethod.HYBRID

            # Ensure template bounding box metadata is available
            template_box = master_template.metadata.get("bounding_box")
            if template_box is None:
                template_box = self._compute_template_bounding_box(
                    master_template.raw_image)
                if template_box:
                    master_template.metadata["bounding_box"] = template_box
                else:
                    logger.warning(
                        f"No bounding box metadata for template {template_id}")

            live_box = self._find_bounding_box(
                image, template_box, template_id)
            bounding_info = {
                "template": template_box,
                "live": live_box,
            }

            # ECC alignment needs the raw image (without histogram equalization)
            # Region calibration uses raw image with feature matching
            # Other methods benefit from preprocessing
            if method == AlignmentMethod.ECC_ALIGNMENT:
                result = self._ecc_alignment(
                    image, master_template, bounding_info)
            elif method == AlignmentMethod.REGION_CALIBRATION:
                result = self._region_calibration_alignment(
                    image, master_template)
            else:
                # Preprocess input image for feature-based methods
                processed_image = self._preprocess_image(image)

                # Perform alignment detection based on method
                if method == AlignmentMethod.HYBRID:
                    result = self._hybrid_alignment(
                        image, processed_image, master_template, bounding_info)
                elif method == AlignmentMethod.TEMPLATE_MATCHING:
                    result = self._template_matching_alignment(
                        processed_image, master_template, bounding_info)
                else:
                    raise ValueError(f"Unknown alignment method: {method}")

            if result:
                # Calculate processing time
                end_time = cv2.getTickCount()
                result.processing_time = (
                    end_time - start_time) / cv2.getTickFrequency()

                # Generate movement instructions
                result.instructions = self._generate_movement_instructions(
                    result)

                logger.info(
                    f"Alignment detection completed: {result.percent_match:.2f}% match")
                return result

        except Exception as e:
            logger.error(f"Alignment detection failed: {e}")

        return None

    def _calculate_image_quality(self, gray_image: np.ndarray) -> Dict[str, float]:
        """
        Calculate image quality metrics for a grayscale image

        Args:
            gray_image: Grayscale image

        Returns:
            Dictionary with brightness, contrast, saturation, clipping, focus, and sharpness metrics
        """
        try:
            # Brightness: mean pixel value
            brightness = float(np.mean(gray_image))

            # Contrast: standard deviation of pixel values
            contrast = float(np.std(gray_image))

            # Clipping: percentage of pixels at extremes (0 or 255)
            total_pixels = gray_image.size
            clipped_pixels = np.sum((gray_image == 0) | (gray_image == 255))
            clipping = float(clipped_pixels / total_pixels)

            # Saturation: for grayscale, use histogram spread
            # Calculate how spread out the histogram is
            hist = cv2.calcHist([gray_image], [0], None, [256], [0, 256])
            hist_normalized = hist / total_pixels
            # Use entropy as a measure of "saturation" (information content)
            hist_normalized = hist_normalized[hist_normalized > 0]
            saturation = float(-np.sum(hist_normalized *
                               np.log2(hist_normalized)))

            # Focus: Laplacian variance (higher = better focus)
            laplacian = cv2.Laplacian(gray_image, cv2.CV_64F)
            focus = float(laplacian.var())

            # Sharpness: Tenengrad variance (gradient magnitude)
            sobelx = cv2.Sobel(gray_image, cv2.CV_64F, 1, 0, ksize=3)
            sobely = cv2.Sobel(gray_image, cv2.CV_64F, 0, 1, ksize=3)
            gradient_magnitude = np.sqrt(sobelx**2 + sobely**2)
            sharpness = float(np.mean(gradient_magnitude))

            return {
                "brightness": brightness,
                "contrast": contrast,
                "clipping": clipping,
                "saturation": saturation,
                "focus": focus,
                "sharpness": sharpness
            }

        except Exception as e:
            logger.warning(f"Image quality calculation failed: {e}")
            return {
                "brightness": 0.0,
                "contrast": 0.0,
                "clipping": 0.0,
                "saturation": 0.0,
                "focus": 0.0,
                "sharpness": 0.0
            }

    def _calculate_lighting_offset(self, master_quality: Dict[str, float],
                                   current_quality: Dict[str, float]) -> Dict[str, float]:
        """
        Calculate lighting offset between master and current image

        Args:
            master_quality: Quality metrics from master template
            current_quality: Quality metrics from current image

        Returns:
            Dictionary with percentage differences for each metric
        """
        try:
            lighting_offset = {}

            for metric in ["brightness", "contrast", "clipping", "saturation", "focus", "sharpness"]:
                master_val = master_quality.get(metric, 0.0)
                current_val = current_quality.get(metric, 0.0)

                # Calculate percentage difference
                if master_val != 0:
                    percent_diff = (
                        (current_val - master_val) / master_val) * 100.0
                else:
                    percent_diff = 0.0 if current_val == 0 else 100.0

                lighting_offset[metric] = percent_diff
                lighting_offset[f"{metric}_master"] = master_val
                lighting_offset[f"{metric}_current"] = current_val

            return lighting_offset

        except Exception as e:
            logger.warning(f"Lighting offset calculation failed: {e}")
            return {}

    def _preprocess_image(self, image: np.ndarray) -> np.ndarray:
        """Preprocess image for better feature detection"""
        # Convert to grayscale if needed
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()

        # Apply Gaussian blur to reduce noise
        blurred = cv2.GaussianBlur(gray, (3, 3), 0)

        # Apply histogram equalization for better contrast
        equalized = cv2.equalizeHist(blurred)

        return equalized

    def _preprocess_for_ecc(self, image: np.ndarray) -> np.ndarray:
        """Preprocess image specifically for ECC alignment"""
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()

        ecc_config = self.config.get("ecc", {})
        blur_kernel = ecc_config.get("pre_blur_kernel", (5, 5))
        if blur_kernel and blur_kernel[0] > 0 and blur_kernel[1] > 0:
            gray = cv2.GaussianBlur(gray, blur_kernel, 0)

        gray_float = gray.astype(np.float32)
        if gray_float.max() > 0:
            gray_float /= 255.0

        return gray_float

    def _compute_template_bounding_box(self, image: np.ndarray) -> Optional[Dict[str, Any]]:
        """Compute bounding box metadata for a template image."""
        try:
            config = self.config.get("bounding_box", {})

            if len(image.shape) == 3:
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                gray = image.copy()

            blur_kernel = config.get("gaussian_blur", (5, 5))
            if blur_kernel and blur_kernel[0] > 0 and blur_kernel[1] > 0:
                gray = cv2.GaussianBlur(gray, blur_kernel, 0)

            canny_low = config.get("canny_low", 50)
            canny_high = config.get("canny_high", 150)
            edges = cv2.Canny(gray, canny_low, canny_high)

            contours, _ = cv2.findContours(
                edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not contours:
                return None

            largest = max(contours, key=cv2.contourArea)
            area = float(cv2.contourArea(largest))
            if area <= 0:
                return None

            rect = cv2.minAreaRect(largest)
            (cx, cy), (w, h), angle = rect
            if w < h:
                w, h = h, w
                angle += 90.0

            angle = ((angle + 90.0) % 180.0) - 90.0
            box_points = cv2.boxPoints(((cx, cy), (w, h), angle))
            aspect_ratio = w / h if h > 0 else None

            bounding_box = {
                "center": (float(cx), float(cy)),
                "size": (float(w), float(h)),
                "angle": float(angle),
                "angle_raw": float(rect[2]),
                "area": float(area),
                "aspect_ratio": float(aspect_ratio) if aspect_ratio is not None else None,
                "box_points": [[float(pt[0]), float(pt[1])] for pt in box_points],
                "contour": [[float(p[0]), float(p[1])] for p in largest.reshape(-1, 2)],
                "confidence": 1.0,
                "area_ratio": 1.0,
                "valid": True,
            }

            return bounding_box

        except Exception as exc:
            logger.warning(f"Template bounding box computation failed: {exc}")
            return None

    def _find_bounding_box(
        self,
        image: np.ndarray,
        template_box: Optional[Dict[str, Any]] = None,
        template_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Detect a bounding box in the image and compute confidence relative to the template box.
        """
        try:
            config = self.config.get("bounding_box", {})
            if len(image.shape) == 3:
                gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                gray = image.copy()

            blur_kernel = config.get("gaussian_blur", (5, 5))
            if blur_kernel and blur_kernel[0] > 0 and blur_kernel[1] > 0:
                gray = cv2.GaussianBlur(gray, blur_kernel, 0)

            canny_low = config.get("canny_low", 50)
            canny_high = config.get("canny_high", 150)
            edges = cv2.Canny(gray, canny_low, canny_high)

            contours, _ = cv2.findContours(
                edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not contours:
                return None

            largest = max(contours, key=cv2.contourArea)
            area = float(cv2.contourArea(largest))
            if area <= 0:
                return None

            rect = cv2.minAreaRect(largest)
            (cx, cy), (w, h), angle = rect

            if w < h:
                w, h = h, w
                angle += 90.0

            angle = ((angle + 90.0) % 180.0) - 90.0
            box_points = cv2.boxPoints(((cx, cy), (w, h), angle))
            aspect_ratio = w / h if h > 0 else None

            area_ratio = None
            area_in_range = False
            preferred_area = config.get(
                "preferred_area_ratio_range", (0.8, 1.2))
            aspect_in_range = False
            angle_delta = None
            translation = None

            confidence_components: List[float] = []

            if template_box:
                template_area = template_box.get("area") or 0.0
                if template_area > 0:
                    area_ratio = area / template_area
                    min_ratio, max_ratio = config.get(
                        "area_ratio_range", (0.7, 1.3))
                    area_in_range = min_ratio <= area_ratio <= max_ratio
                    area_band = max(abs(1.0 - min_ratio), abs(max_ratio - 1.0))
                    if area_band > 0:
                        area_conf = max(
                            0.0,
                            1.0 - min(1.0, abs(area_ratio - 1.0) / area_band),
                        )
                        if preferred_area[0] <= area_ratio <= preferred_area[1]:
                            area_conf = max(area_conf, 0.9)
                        confidence_components.append(area_conf)

                template_aspect = template_box.get("aspect_ratio")
                if (
                    template_aspect
                    and template_aspect > 0
                    and aspect_ratio is not None
                    and aspect_ratio > 0
                ):
                    aspect_ratio_diff = abs(
                        aspect_ratio - template_aspect) / template_aspect
                    tolerance = config.get("aspect_ratio_tolerance", 0.25)
                    aspect_in_range = aspect_ratio_diff <= tolerance
                    if tolerance > 0:
                        aspect_conf = max(
                            0.0,
                            1.0 - min(1.0, aspect_ratio_diff / tolerance),
                        )
                        confidence_components.append(aspect_conf)

                template_angle = template_box.get("angle")
                if template_angle is not None:
                    angle_delta = angle - float(template_angle)
                else:
                    angle_delta = angle

                template_center = template_box.get("center")
                if template_center:
                    translation = (
                        float(cx) - float(template_center[0]),
                        float(cy) - float(template_center[1]),
                    )
            else:
                angle_delta = angle

            if angle_delta is not None:
                while angle_delta > 90.0:
                    angle_delta -= 180.0
                while angle_delta <= -90.0:
                    angle_delta += 180.0

            prev_info = self._recent_bounding_boxes.get(
                template_id) if template_id else None
            angle_deviation = None
            stable_angle = False
            angle_threshold = config.get("angle_stability_threshold", 5.0)

            if prev_info and prev_info.get("angle") is not None:
                angle_deviation = abs(angle - float(prev_info["angle"]))
                stable_angle = angle_deviation <= angle_threshold
                if angle_threshold > 0:
                    stability_conf = max(
                        0.0,
                        1.0 - min(1.0, angle_deviation /
                                  max(angle_threshold, 1e-5)),
                    )
                    confidence_components.append(stability_conf)
            else:
                stable_angle = True
                if template_id:
                    confidence_components.append(1.0)

            confidence = (
                sum(confidence_components) / len(confidence_components)
                if confidence_components
                else 0.0
            )

            min_area = config.get("min_contour_area", 0.0)
            valid = area >= min_area
            if area_ratio is not None:
                valid = valid and area_in_range
            if template_box and template_box.get("aspect_ratio") and aspect_ratio is not None:
                valid = valid and aspect_in_range

            if area < max(min_area, 1.0):
                confidence = 0.0

            bounding_info = {
                "center": (float(cx), float(cy)),
                "size": (float(w), float(h)),
                "angle": float(angle),
                "raw_angle": float(rect[2]),
                "angle_delta": float(angle_delta) if angle_delta is not None else None,
                "area": float(area),
                "area_ratio": float(area_ratio) if area_ratio is not None else None,
                "aspect_ratio": float(aspect_ratio) if aspect_ratio is not None else None,
                "box_points": [[float(pt[0]), float(pt[1])] for pt in box_points],
                "confidence": float(confidence),
                "valid": bool(valid),
                "translation": tuple(float(v) for v in translation) if translation else None,
                "angle_deviation": float(angle_deviation) if angle_deviation is not None else None,
                "stable_angle": bool(stable_angle),
            }

            if template_id:
                self._recent_bounding_boxes[template_id] = bounding_info

            log_level = config.get("log_level", logging.INFO)
            logger.log(
                log_level,
                (
                    f"Detected bounding box (template={template_id or 'N/A'}): "
                    f"angle={bounding_info['angle']:.2f}°, "
                    f"delta={bounding_info.get('angle_delta', 0.0):.2f}°, "
                    f"area_ratio={bounding_info.get('area_ratio', 0.0):.3f}, "
                    f"confidence={bounding_info['confidence']:.3f}"
                ),
            )

            return bounding_info

        except Exception as exc:
            logger.warning(f"Bounding box detection failed: {exc}")
            return None

    def _estimate_rotation_from_contours(self, image: np.ndarray, template: np.ndarray) -> Optional[float]:
        """Estimate rotation angle between two images using contour analysis"""
        try:
            def find_largest_rect_angle(img):
                """Find the angle of the largest rectangular contour in the image"""
                if len(img.shape) == 3:
                    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                else:
                    gray = img.copy()

                # Edge detection
                edges = cv2.Canny(gray, 50, 150, apertureSize=3)

                # Find contours
                contours, _ = cv2.findContours(
                    edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

                if not contours:
                    return None, None

                # Find the largest contour
                largest_contour = max(contours, key=cv2.contourArea)

                # Fit a rotated rectangle
                if len(largest_contour) < 5:
                    return None, None

                rect = cv2.minAreaRect(largest_contour)
                (cx, cy), (w, h), angle = rect

                # minAreaRect angle is in range [-90, 0)
                # The angle is measured from the horizontal (x-axis) to the first side
                # We want a consistent representation where 0° is horizontal with longer side along x

                # Ensure width is the longer dimension
                if w < h:
                    w, h = h, w
                    angle = angle + 90

                # Now angle represents rotation of the longer side from horizontal
                # Normalize to [-180, 180)
                while angle >= 180:
                    angle -= 360
                while angle < -180:
                    angle += 360

                return angle, (w, h)

            template_angle, template_size = find_largest_rect_angle(template)
            image_angle, image_size = find_largest_rect_angle(image)

            if template_angle is None or image_angle is None:
                return None

            rotation_diff = image_angle - template_angle

            # Normalize to [-180, 180]
            while rotation_diff > 180:
                rotation_diff -= 360
            while rotation_diff < -180:
                rotation_diff += 360

            # minAreaRect has 90° ambiguity - a rectangle at angle θ looks the same as θ+90°
            # when dimensions are swapped. We need to return all possible interpretations
            # so ECC can try them and pick the best one.

            # Generate possible rotations (accounting for 90° and 180° ambiguities)
            candidates = [
                rotation_diff,
                rotation_diff + 90,
                rotation_diff - 90,
            ]

            # Normalize all candidates to [-180, 180] and return as list
            normalized_candidates = []
            for cand in candidates:
                while cand > 180:
                    cand -= 360
                while cand <= -180:
                    cand += 360
                normalized_candidates.append(cand)

            # Remove duplicates
            normalized_candidates = list(dict.fromkeys(normalized_candidates))

            logger.info(
                f"Contour-based rotation candidates: {[f'{c:.1f}°' for c in normalized_candidates]}")
            return normalized_candidates

        except Exception as e:
            logger.warning(f"Contour-based rotation estimation failed: {e}")
            return None

    def _extract_all_features(self, image: np.ndarray) -> Dict[str, Any]:
        """Extract features using all available methods"""
        features = {}

        # SIFT features
        try:
            kp_sift, desc_sift = self.sift_detector.detectAndCompute(
                image, None)
            features['sift'] = {
                'keypoints': kp_sift,
                'descriptors': desc_sift
            }
        except Exception as e:
            logger.warning(f"SIFT feature extraction failed: {e}")
            features['sift'] = {'keypoints': [], 'descriptors': None}

        # ORB features
        try:
            kp_orb, desc_orb = self.orb_detector.detectAndCompute(image, None)
            features['orb'] = {
                'keypoints': kp_orb,
                'descriptors': desc_orb
            }
        except Exception as e:
            logger.warning(f"ORB feature extraction failed: {e}")
            features['orb'] = {'keypoints': [], 'descriptors': None}

        # Harris corners
        try:
            harris_response = cv2.cornerHarris(image,
                                               self.config["harris"]["block_size"],
                                               self.config["harris"]["ksize"],
                                               self.config["harris"]["k"])
            corners = cv2.goodFeaturesToTrack(image,
                                              maxCorners=100,
                                              qualityLevel=self.config["harris"]["threshold"],
                                              minDistance=self.config["harris"]["min_distance"])
            features['harris'] = {
                'corners': corners,
                'response': harris_response
            }
        except Exception as e:
            logger.warning(f"Harris corner detection failed: {e}")
            features['harris'] = {'corners': None, 'response': None}

        return features

    def _region_calibration_alignment(self, image: np.ndarray,
                                      template: MasterTemplate) -> Optional[AlignmentResult]:
        """
        Perform alignment using region calibration with 4-point tracking

        Args:
            image: Input image to analyze
            template: Master template with calibration points

        Returns:
            AlignmentResult with position, rotation, scale, and lighting offsets
        """
        try:
            if template.calibration_points is None:
                logger.error("Template does not have calibration points")
                return None

            # Convert image to grayscale if needed
            if len(image.shape) == 3:
                gray_image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                gray_image = image.copy()

            # Use feature matching to find the region in the current image
            # Extract SIFT features from template ROI and current image
            template_roi = template.raw_image

            kp_template, desc_template = self.sift_detector.detectAndCompute(
                template_roi, None)
            kp_image, desc_image = self.sift_detector.detectAndCompute(
                gray_image, None)

            logger.info(f"Template ROI shape: {template_roi.shape}")
            logger.info(f"Current image shape: {gray_image.shape}")
            logger.info(f"Template keypoints: {len(kp_template) if kp_template else 0}")
            logger.info(f"Image keypoints: {len(kp_image) if kp_image else 0}")
            logger.info(f"Template descriptors: {desc_template.shape if desc_template is not None else 'None'}")
            logger.info(f"Image descriptors: {desc_image.shape if desc_image is not None else 'None'}")

            if desc_template is None or desc_image is None or len(kp_template) < 4 or len(kp_image) < 4:
                logger.warning(
                    f"Not enough features detected for region calibration: "
                    f"template_kp={len(kp_template) if kp_template else 0}, "
                    f"image_kp={len(kp_image) if kp_image else 0}, "
                    f"template_desc={desc_template is not None}, "
                    f"image_desc={desc_image is not None}")
                return None

            # Match features using FLANN matcher for better performance
            FLANN_INDEX_KDTREE = 1
            index_params = dict(algorithm=FLANN_INDEX_KDTREE, trees=5)
            search_params = dict(checks=50)
            flann = cv2.FlannBasedMatcher(index_params, search_params)

            matches = flann.knnMatch(desc_template, desc_image, k=2)
            logger.info(f"Raw matches found: {len(matches)}")

            # Apply Lowe's ratio test
            good_matches = []
            for match_pair in matches:
                if len(match_pair) == 2:
                    m, n = match_pair
                    if m.distance < 0.7 * n.distance:
                        good_matches.append(m)

            logger.info(f"Good matches after ratio test: {len(good_matches)}")

            # If not enough matches, try template matching as fallback
            if len(good_matches) < 4:
                logger.warning(f"Not enough good matches: {len(good_matches)} (need at least 4)")
                logger.info("Attempting template matching fallback...")

                # Try direct template matching
                try:
                    result = cv2.matchTemplate(gray_image, template_roi, cv2.TM_CCOEFF_NORMED)
                    min_val, max_val, min_loc, max_loc = cv2.minMaxLoc(result)

                    logger.info(f"Template matching score: {max_val:.3f} at {max_loc}")

                    if max_val > 0.5:  # Reasonable match threshold
                        # Use template matching result
                        h_roi, w_roi = template_roi.shape[:2]
                        top_left = max_loc
                        current_center = np.array([top_left[0] + w_roi/2, top_left[1] + h_roi/2])

                        # Get calibration center
                        calibration_center = np.array(template.metadata.get(
                            "calibration_center",
                            [gray_image.shape[1] / 2.0, gray_image.shape[0] / 2.0]
                        ))

                        position_offset = (
                            float(current_center[0] - calibration_center[0]),
                            float(current_center[1] - calibration_center[1])
                        )

                        # Simple result with template matching (no rotation/scale)
                        logger.info(f"Template matching fallback successful: offset={position_offset}")

                        # Extract ROI for quality comparison
                        current_roi = gray_image[top_left[1]:top_left[1]+h_roi,
                                                 top_left[0]:top_left[0]+w_roi]

                        if current_roi.shape == template_roi.shape:
                            current_quality = self._calculate_image_quality(current_roi)
                            master_quality = template.metadata.get("master_quality", {})
                            lighting_offset = self._calculate_lighting_offset(master_quality, current_quality)

                            # Create simplified result
                            return self._create_alignment_result(
                                position_offset=position_offset,
                                rotation_offset=0.0,
                                scale_factor=1.0,
                                match_confidence=float(max_val),
                                keypoints_matched=0,
                                lighting_offset=lighting_offset,
                                method_used="region_calibration_template_matching",
                                calibration_center=calibration_center.tolist(),
                                current_center=current_center.tolist()
                            )
                except Exception as e:
                    logger.error(f"Template matching fallback failed: {e}")

                return None

            # Find homography from template ROI to current image
            src_pts = np.float32(
                [kp_template[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32(
                [kp_image[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)

            homography, mask = cv2.findHomography(
                src_pts, dst_pts, cv2.RANSAC, 5.0)

            if homography is None:
                logger.warning("Failed to find homography")
                return None

            # Get the corners of the template ROI
            h_roi, w_roi = template_roi.shape[:2]
            template_corners = np.float32([
                [0, 0],
                [w_roi - 1, 0],
                [w_roi - 1, h_roi - 1],
                [0, h_roi - 1]
            ]).reshape(-1, 1, 2)

            # Transform corners to current image space
            current_corners = cv2.perspectiveTransform(
                template_corners, homography)
            current_corners = current_corners.reshape(4, 2)

            # Calculate the center of the region in current image
            current_center = np.mean(current_corners, axis=0)

            # Get the calibration center from template metadata
            # This is where the region WAS when we calibrated
            calibration_center = np.array(template.metadata.get(
                "calibration_center",
                # fallback to image center
                [gray_image.shape[1] / 2.0, gray_image.shape[0] / 2.0]
            ))

            # Position offset: how far the current region center is from calibration position
            # Positive X = region moved right, Positive Y = region moved down
            position_offset = (
                float(current_center[0] - calibration_center[0]),
                float(current_center[1] - calibration_center[1])
            )

            # Calculate rotation offset
            # Use the top edge vector to determine rotation
            top_edge = current_corners[1] - current_corners[0]
            rotation_rad = np.arctan2(top_edge[1], top_edge[0])
            rotation_deg = np.degrees(rotation_rad)

            # Normalize rotation to [-180, 180]
            rotation_deg = ((rotation_deg + 180) % 360) - 180

            # Calculate scale factor
            # Compare current edge lengths to template edge lengths
            current_width = np.linalg.norm(
                current_corners[1] - current_corners[0])
            current_height = np.linalg.norm(
                current_corners[3] - current_corners[0])
            template_width = w_roi
            template_height = h_roi

            scale_x = current_width / template_width
            scale_y = current_height / template_height
            scale_factor = float((scale_x + scale_y) / 2.0)

            # Extract current ROI for quality comparison
            roi_width = int(w_roi)
            roi_height = int(h_roi)
            dst_pts_roi = np.float32([
                [0, 0],
                [roi_width - 1, 0],
                [roi_width - 1, roi_height - 1],
                [0, roi_height - 1]
            ])

            # Inverse homography to extract aligned ROI
            transform_matrix = cv2.getPerspectiveTransform(
                current_corners.astype(np.float32),
                dst_pts_roi
            )
            current_roi = cv2.warpPerspective(
                gray_image, transform_matrix, (roi_width, roi_height))

            # Calculate image quality metrics
            current_quality = self._calculate_image_quality(current_roi)
            master_quality = template.metadata.get("master_quality", {})

            if not master_quality:
                # Calculate it now if not stored
                master_quality = self._calculate_image_quality(template_roi)
                template.metadata["master_quality"] = master_quality

            # Calculate lighting offset
            lighting_offset = self._calculate_lighting_offset(
                master_quality, current_quality)

            # Calculate feature matching quality
            inliers = np.sum(mask) if mask is not None else len(good_matches)
            match_ratio = inliers / len(good_matches)
            
            # Get alignment quality config
            quality_config = self.config.get("alignment_quality", {})
            use_exponential = quality_config.get("use_exponential_decay", True)
            pos_weight = quality_config.get("position_weight", 0.37)
            rot_weight = quality_config.get("rotation_weight", 0.37)
            scale_weight = quality_config.get("scale_weight", 0.10)
            lighting_weight = quality_config.get("lighting_weight", 0.07)
            feature_weight = quality_config.get("feature_weight", 0.05)
            boundary_weight = quality_config.get("boundary_weight", 0.04)
            
            # Calculate alignment quality based on actual misalignment
            # Using Gaussian/exponential decay for smooth, unbounded degradation
            
            # Extract sigma values for both modes
            pos_sigma = quality_config.get("position_sigma_pixels", 50.0)
            rot_sigma = quality_config.get("rotation_sigma_degrees", 10.0)
            scale_sigma = quality_config.get("scale_sigma", 0.06)
            
            # Calculate raw deviations
            position_distance = np.sqrt(position_offset[0]**2 + position_offset[1]**2)
            rotation_abs = abs(rotation_deg)
            scale_deviation = abs(scale_factor - 1.0)
            
            if use_exponential:
                # EXPONENTIAL DECAY - smooth degradation, never hard-capped
                # Quality = exp(-(deviation/sigma)²)
                # This ensures extreme misalignment ALWAYS matters more
                # 100px is MUCH worse than 50px (not capped at 0)
                
                # Gaussian decay: quality drops smoothly but never hits absolute zero
                position_quality = np.exp(-(position_distance / pos_sigma) ** 2)
                rotation_quality = np.exp(-(rotation_abs / rot_sigma) ** 2)
                scale_quality = np.exp(-(scale_deviation / scale_sigma) ** 2)
                
                # For logging
                max_pos_dev = pos_sigma
                max_rot_dev = rot_sigma
                
            else:
                # LINEAR DECAY - legacy behavior with hard caps
                # NOT recommended for ML use cases
                max_pos_dev = pos_sigma * 2.5
                max_rot_dev = rot_sigma * 3
                max_scale_dev = scale_sigma * 3.3
                
                position_quality = max(0.0, 1.0 - min(1.0, position_distance / max_pos_dev))
                rotation_quality = max(0.0, 1.0 - min(1.0, rotation_abs / max_rot_dev))
                scale_quality = max(0.0, 1.0 - min(1.0, scale_deviation / max_scale_dev))
            
            # 4. Image quality / lighting quality
            # Combine brightness, contrast, saturation deviations into single quality metric
            if use_exponential:
                lighting_sigma = quality_config.get("lighting_sigma_percent", 30.0)
                
                # Get percentage deviations from master
                brightness_dev = abs(lighting_offset.get("brightness", 0))
                contrast_dev = abs(lighting_offset.get("contrast", 0))
                saturation_dev = abs(lighting_offset.get("saturation", 0))
                
                # Average the absolute percentage deviations
                avg_lighting_dev = (brightness_dev + contrast_dev + saturation_dev) / 3.0
                
                # Exponential decay based on average deviation
                lighting_quality = np.exp(-(avg_lighting_dev / lighting_sigma) ** 2)
            else:
                # Linear decay for legacy mode
                max_lighting_dev = quality_config.get("lighting_sigma_percent", 30.0) * 2.5
                brightness_dev = abs(lighting_offset.get("brightness", 0))
                contrast_dev = abs(lighting_offset.get("contrast", 0))
                saturation_dev = abs(lighting_offset.get("saturation", 0))
                avg_lighting_dev = (brightness_dev + contrast_dev + saturation_dev) / 3.0
                lighting_quality = max(0.0, 1.0 - min(1.0, avg_lighting_dev / max_lighting_dev))
            
            # 5. Feature matching quality
            # Apply floor to feature quality - when alignment is good, feature matching should be high
            # Only penalize if match_ratio drops significantly below expected baseline
            baseline_match_ratio = 0.70  # Expected minimum for well-aligned regions
            if match_ratio >= baseline_match_ratio:
                # Above baseline: quality is excellent (90-100%)
                feature_quality = 0.9 + 0.1 * ((match_ratio - baseline_match_ratio) / (1.0 - baseline_match_ratio))
            else:
                # Below baseline: penalize proportionally
                feature_quality = match_ratio / baseline_match_ratio * 0.9
            
            # 6. Boundary quality - check geometric boundaries
            # This is just for the quality calculation, not the status
            img_h, img_w = gray_image.shape[:2]
            margin = 20  # pixels
            geometrically_inside = (
                np.all(current_corners[:, 0] >= margin) and
                np.all(current_corners[:, 0] < img_w - margin) and
                np.all(current_corners[:, 1] >= margin) and
                np.all(current_corners[:, 1] < img_h - margin)
            )
            boundary_quality = 1.0 if geometrically_inside else 0.5

            # Combined alignment quality (weighted average)
            # Weights: position(37%) + rotation(37%) + scale(10%) + lighting(7%) + feature(5%) + boundary(4%) = 100%
            alignment_quality = (
                position_quality * pos_weight +
                rotation_quality * rot_weight +
                scale_quality * scale_weight +
                lighting_quality * lighting_weight +
                feature_quality * feature_weight +
                boundary_quality * boundary_weight
            )
            
            # Final percent match is alignment quality as percentage
            percent_match = alignment_quality * 100.0
            
            # Determine status based on percent_match threshold (not geometric position)
            outside_threshold = quality_config.get("outside_threshold", 70.0)
            inside = percent_match >= outside_threshold
            
            # Overall quality assessment (for confidence score)
            # Separate calculation for backward compatibility
            brightness_quality_compat = max(
                0, 1.0 - abs(lighting_offset.get("brightness", 0)) / 100.0)
            contrast_quality_compat = max(
                0, 1.0 - abs(lighting_offset.get("contrast", 0)) / 100.0)
            lighting_quality_compat = (brightness_quality_compat + contrast_quality_compat) / 2.0
            quality_score = (alignment_quality + lighting_quality_compat) / 2.0

            # Add region status to lighting offset
            lighting_offset["region_status"] = "INSIDE" if inside else "OUTSIDE"
            lighting_offset["quality_score"] = quality_score
            
            decay_type = "exponential" if use_exponential else "linear"
            logger.info(
                f"Region calibration alignment ({decay_type} decay): "
                f"pos=({position_offset[0]:.1f}, {position_offset[1]:.1f})px [dist={position_distance:.1f}px], "
                f"rot={rotation_deg:.1f}°, scale={scale_factor:.3f}, "
                f"lighting_dev={avg_lighting_dev:.1f}%, status={lighting_offset['region_status']}"
            )
            logger.info(
                f"Quality breakdown: "
                f"pos={position_quality:.4f} (σ={pos_sigma if use_exponential else max_pos_dev:.1f}), "
                f"rot={rotation_quality:.4f} (σ={rot_sigma if use_exponential else max_rot_dev:.1f}), "
                f"scale={scale_quality:.4f}, lighting={lighting_quality:.4f} (dev={avg_lighting_dev:.1f}%), "
                f"features={feature_quality:.4f}, boundary={boundary_quality:.2f} → match={percent_match:.1f}%"
            )

            success_threshold = quality_config.get("success_threshold", 70.0)
            
            return AlignmentResult(
                success=percent_match >= success_threshold,
                percent_match=percent_match,
                confidence=alignment_quality,
                method_used="region_calibration",
                position_offset=position_offset,
                rotation_offset=rotation_deg,
                scale_factor=scale_factor,
                instructions={},
                keypoints_matched=int(inliers),
                processing_time=0,
                timestamp=str(np.datetime64('now')),
                lighting_offset=lighting_offset
            )

        except Exception as e:
            logger.error(f"Region calibration alignment failed: {e}")
            import traceback
            traceback.print_exc()
            return None

    def _ecc_alignment(
        self,
        image: np.ndarray,
        template: MasterTemplate,
        bounding_info: Optional[Dict[str, Optional[Dict[str, Any]]]] = None,
    ) -> Optional[AlignmentResult]:
        """Perform alignment using ECC (Enhanced Correlation Coefficient)"""
        try:
            config = self.config["ecc"]

            # Convert to grayscale for quality metrics
            if len(image.shape) == 3:
                gray_image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                gray_image = image.copy()

            # Preprocess input image
            processed_image = self._preprocess_for_ecc(image)

            # Use the raw grayscale template (without histogram equalization) for ECC
            # Histogram equalization destroys spatial alignment information
            raw_template = template.raw_image

            # Apply the same ECC preprocessing to the raw template
            blur_kernel = config.get("pre_blur_kernel", (5, 5))
            if blur_kernel and blur_kernel[0] > 0 and blur_kernel[1] > 0:
                blurred_template = cv2.GaussianBlur(
                    raw_template, blur_kernel, 0)
            else:
                blurred_template = raw_template

            processed_template = blurred_template.astype(np.float32)
            if processed_template.max() > 0:
                processed_template /= 255.0

            if processed_template.shape != processed_image.shape:
                processed_template = cv2.resize(
                    processed_template,
                    (processed_image.shape[1], processed_image.shape[0]),
                    interpolation=cv2.INTER_LINEAR
                )

            motion = config.get("motion", cv2.MOTION_EUCLIDEAN)

            # Estimate initial rotation using contour analysis for better convergence
            rotation_candidates = self._estimate_rotation_from_contours(
                image, template.raw_image)

            criteria = (
                cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT,
                config.get("max_iterations", 100),
                config.get("epsilon", 1e-6)
            )

            # Try ECC with different initial rotation estimates and pick the best one
            best_result = None
            selection_tolerance = config.get("selection_tolerance", 0.01)
            rotation_pref_weight = config.get(
                "rotation_preference_weight", 0.0)
            rotation_pref_limit = config.get("rotation_preference_limit", 90.0)
            candidate_results: List[Dict[str, Any]] = []

            # Determine which candidates to try
            candidates_to_try = []
            if rotation_candidates is not None and isinstance(rotation_candidates, list):
                # Try all contour-based candidates for large rotations
                candidates_to_try = [
                    c for c in rotation_candidates if abs(c) > 5.0]

            # Always try identity matrix (no initial rotation) as fallback
            if not candidates_to_try or any(abs(c) < 5.0 for c in rotation_candidates or []):
                candidates_to_try.insert(0, None)  # None means identity matrix

            for candidate in candidates_to_try:
                if motion == cv2.MOTION_HOMOGRAPHY:
                    warp_matrix = np.eye(3, 3, dtype=np.float32)
                else:
                    warp_matrix = np.eye(2, 3, dtype=np.float32)

                    if candidate is not None:
                        # Convert degrees to radians
                        theta = math.radians(candidate)
                        cos_theta = math.cos(theta)
                        sin_theta = math.sin(theta)

                        # Build rotation matrix (no translation yet)
                        warp_matrix[0, 0] = cos_theta
                        warp_matrix[0, 1] = -sin_theta
                        warp_matrix[1, 0] = sin_theta
                        warp_matrix[1, 1] = cos_theta

                try:
                    correlation, test_warp = cv2.findTransformECC(
                        processed_template,
                        processed_image,
                        warp_matrix,
                        motion,
                        criteria,
                        None,
                        config.get("gauss_filter_size", 5)
                    )

                    # Estimate rotation for tie-breaking between similar correlations
                    if motion == cv2.MOTION_HOMOGRAPHY:
                        warp_subset = test_warp[:2, :]
                    else:
                        warp_subset = test_warp
                    rotation_estimate = math.degrees(
                        math.atan2(warp_subset[1, 0], warp_subset[0, 0]))
                    rotation_estimate = ((rotation_estimate + 180) % 360) - 180

                    if rotation_pref_limit > 0:
                        rotation_normalized = min(
                            abs(rotation_estimate), rotation_pref_limit) / rotation_pref_limit
                    else:
                        rotation_normalized = abs(rotation_estimate) / 90.0
                    score = correlation - rotation_pref_weight * rotation_normalized

                    if best_result is None:
                        best_result = {
                            "correlation": correlation,
                            "warp": test_warp,
                            "candidate": candidate,
                            "rotation": rotation_estimate,
                            "score": score,
                        }
                    else:
                        if score > best_result["score"] + 1e-9 or (
                            abs(score - best_result["score"]
                                ) <= selection_tolerance
                            and abs(rotation_estimate) < abs(best_result["rotation"])
                        ):
                            best_result = {
                                "correlation": correlation,
                                "warp": test_warp,
                                "candidate": candidate,
                                "rotation": rotation_estimate,
                                "score": score,
                            }

                    candidate_results.append({
                        "correlation": correlation,
                        "warp": test_warp,
                        "candidate": candidate,
                        "rotation": rotation_estimate,
                        "score": score,
                    })

                except cv2.error:
                    continue

            if best_result is None:
                logger.warning(
                    f"ECC alignment failed for all rotation candidates")
                return None

            if abs(best_result["rotation"]) > rotation_pref_limit and candidate_results:
                near_zero_candidates = [
                    c for c in candidate_results if abs(c["rotation"]) <= 10.0
                ]
                if near_zero_candidates:
                    best_near_zero = max(
                        near_zero_candidates, key=lambda c: c["score"])
                    score_gap = best_result["score"] - best_near_zero["score"]
                    corr_gap = best_result["correlation"] - \
                        best_near_zero["correlation"]
                    if score_gap <= selection_tolerance and corr_gap <= selection_tolerance:
                        logger.info(
                            f"Preferring low-rotation ECC solution ({best_near_zero['rotation']:.2f}°) "
                            f"over {best_result['rotation']:.2f}° due to small score gap ({score_gap:.4f})"
                        )
                        best_result = best_near_zero

            warp_matrix = best_result["warp"]
            correlation = best_result["correlation"]
            best_candidate = best_result["candidate"]

            if best_candidate is not None:
                logger.info(
                    f"Best ECC result with rotation init: {best_candidate:.2f}° (correlation: {correlation:.3f})")
            else:
                logger.info(
                    f"Best ECC result with identity init (correlation: {correlation:.3f})")

            if motion == cv2.MOTION_HOMOGRAPHY:
                warp_subset = warp_matrix[:2, :]
            else:
                warp_subset = warp_matrix

            rotation = math.degrees(math.atan2(
                warp_subset[1, 0], warp_subset[0, 0]))
            tx = warp_subset[0, 2]
            ty = warp_subset[1, 2]

            # For large rotations with poor ECC correlation, prefer candidates with larger absolute values
            # (ECC often fails on large rotations and settles on a small rotation)
            if correlation < 0.3 and rotation_candidates is not None and isinstance(rotation_candidates, list):
                # If the ECC result is much smaller than available candidates, use the largest candidate
                max_candidate = max(rotation_candidates, key=abs)

                if abs(max_candidate) > abs(rotation) + 30:
                    logger.info(
                        f"Low ECC correlation ({correlation:.3f}), using largest rotation candidate: {max_candidate:.2f}° instead of ECC: {rotation:.2f}°")
                    rotation = max_candidate
            # For large rotations, the warp matrix translation includes both:
            # 1. The actual physical translation of the object
            # 2. The apparent translation caused by rotating around a point (ECC origin)
            #
            # To get the actual translation, we need to find the object centers in both images
            # and measure how much the center moved.

            def find_rectangle_center(img):
                """Find the center of the largest rectangle in the image"""
                try:
                    if len(img.shape) == 3:
                        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                    else:
                        gray = img

                    edges = cv2.Canny(gray, 50, 150)
                    contours, _ = cv2.findContours(
                        edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

                    if contours:
                        largest = max(contours, key=cv2.contourArea)
                        if len(largest) >= 5:
                            rect = cv2.minAreaRect(largest)
                            (cx, cy), _, _ = rect
                            return np.array([cx, cy])
                except:
                    pass
                return None

            # Find object centers in both images
            template_center = find_rectangle_center(template.raw_image)
            image_center = find_rectangle_center(image)

            if template_center is not None and image_center is not None and abs(rotation) > 5:
                # The actual translation is just the difference in centers
                actual_translation = image_center - template_center
                position_offset = (
                    actual_translation[0], actual_translation[1])
                logger.info(
                    f"Using contour-based centers: template={template_center}, image={image_center}, translation=({position_offset[0]:.1f}, {position_offset[1]:.1f})")
            else:
                # For small rotations or if contour detection fails, use ECC translation directly
                position_offset = (tx, ty)
                logger.info(
                    f"Using ECC translation directly: ({tx:.1f}, {ty:.1f})")

            # Calculate image quality metrics and lighting offset
            current_quality = self._calculate_image_quality(gray_image)
            master_quality = template.metadata.get("master_quality", {})
            
            if not master_quality:
                # Calculate it now if not stored
                master_quality = self._calculate_image_quality(raw_template)
                template.metadata["master_quality"] = master_quality
            
            lighting_offset = self._calculate_lighting_offset(
                master_quality, current_quality)

            return AlignmentResult(
                success=correlation >= config.get("min_correlation", 0.5),
                percent_match=max(0.0, min(1.0, correlation)) * 100,
                confidence=max(0.0, min(1.0, correlation)),
                method_used="ecc_alignment",
                position_offset=position_offset,
                rotation_offset=rotation,
                scale_factor=1.0,
                instructions={},
                keypoints_matched=0,
                processing_time=0,
                timestamp=str(np.datetime64('now')),
                lighting_offset=lighting_offset
            )

        except Exception as e:
            logger.error(f"ECC alignment failed: {e}")
            return None

    def _hybrid_alignment(self, raw_image: np.ndarray, processed_image: np.ndarray, template: MasterTemplate, bounding_info: Optional[Dict[str, Optional[Dict[str, Any]]]] = None) -> Optional[AlignmentResult]:
        """Perform hybrid alignment using multiple methods"""
        results = []
        weights = self.config["hybrid"]["weights"]

        ecc_result = self._ecc_alignment(raw_image, template, bounding_info)
        if ecc_result:
            results.append((ecc_result, weights.get("ecc_alignment", 0.0)))

        tm_result = self._template_matching_alignment(
            processed_image, template, bounding_info)
        if tm_result:
            results.append((tm_result, weights.get("template_matching", 0.0)))

        if not results:
            return None

        # Weighted combination of results
        weight_values = [weight for _, weight in results]
        total_weight = sum(weight_values)
        if total_weight == 0:
            total_weight = float(len(results))
            weight_values = [1.0] * len(results)

        weighted_match = sum(result.percent_match * weight for (result, _),
                             weight in zip(results, weight_values)) / total_weight
        weighted_confidence = sum(result.confidence * weight for (result, _),
                                  weight in zip(results, weight_values)) / total_weight

        if ecc_result and ecc_result in [r for r, _ in results]:
            pose_result = ecc_result
        elif tm_result and tm_result in [r for r, _ in results]:
            pose_result = tm_result
        else:
            pose_result = max(results, key=lambda x: x[0].confidence)[0]

        final_position = pose_result.position_offset
        final_rotation = pose_result.rotation_offset
        final_scale = pose_result.scale_factor
        final_keypoints = pose_result.keypoints_matched
        final_lighting_offset = pose_result.lighting_offset

        if ecc_result and tm_result:
            rotation_gap = abs(ecc_result.rotation_offset -
                               tm_result.rotation_offset)
            confidence_margin = ecc_result.confidence - tm_result.confidence
            if (
                rotation_gap > 40.0
                and tm_result.success
                and confidence_margin <= 0.15
            ):
                logger.info(
                    f"Hybrid alignment using template-matching rotation ({tm_result.rotation_offset:.2f}°) "
                    f"instead of ECC ({ecc_result.rotation_offset:.2f}°) due to large discrepancy"
                )
                final_rotation = tm_result.rotation_offset
                final_scale = tm_result.scale_factor or final_scale
                final_keypoints = max(
                    final_keypoints, tm_result.keypoints_matched)

            # For pure translations (small rotation), prefer ECC scale (1.0) over template matching scale
            # Template matching often finds spurious scale changes for translated images
            if abs(final_rotation) < 5.0 and ecc_result.scale_factor == 1.0:
                if abs(tm_result.scale_factor - 1.0) > 0.1:
                    logger.info(
                        f"Small rotation detected ({final_rotation:.2f}°), using ECC scale (1.0) "
                        f"instead of template-matching scale ({tm_result.scale_factor:.3f})"
                    )
                    final_scale = 1.0
        elif tm_result and not ecc_result:
            # When only template matching succeeds and rotation is small, assume scale = 1.0
            # Template matching can find spurious scale changes for pure translations
            if abs(final_rotation) < 5.0 and abs(final_scale - 1.0) > 0.1:
                logger.info(
                    f"Template-matching only with small rotation ({final_rotation:.2f}°), "
                    f"forcing scale to 1.0 instead of {final_scale:.3f}"
                )
                final_scale = 1.0

        return AlignmentResult(
            success=weighted_match >= 20,
            percent_match=weighted_match,
            confidence=weighted_confidence,
            method_used="hybrid",
            position_offset=final_position,
            rotation_offset=final_rotation,
            scale_factor=final_scale,
            instructions={},
            keypoints_matched=final_keypoints,
            processing_time=0,  # Will be set by caller
            timestamp=str(np.datetime64('now')),
            lighting_offset=final_lighting_offset
        )

    def _template_matching_alignment(self, image: np.ndarray, template: MasterTemplate, bounding_info: Optional[Dict[str, Optional[Dict[str, Any]]]] = None) -> Optional[AlignmentResult]:
        """Perform template matching alignment"""
        try:
            # Convert to grayscale for quality metrics
            if len(image.shape) == 3:
                gray_image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            else:
                gray_image = image.copy()
            
            template_img = template.image
            config = self.config["template_matching"]

            best_match = 0
            best_location = None
            best_scale = 1.0
            best_rotation = 0.0

            # Multi-scale template matching
            scale_range = config["scale_range"]
            scale_steps = config["scale_steps"]
            rotation_range = config["rotation_range"]
            rotation_steps = config["rotation_steps"]

            for scale in np.linspace(scale_range[0], scale_range[1], scale_steps):
                # Resize template
                h, w = template_img.shape
                new_h, new_w = int(h * scale), int(w * scale)
                if new_h < 10 or new_w < 10 or new_h > image.shape[0] or new_w > image.shape[1]:
                    continue

                resized_template = cv2.resize(template_img, (new_w, new_h))

                # Multi-rotation template matching
                for rotation in np.linspace(rotation_range[0], rotation_range[1], rotation_steps):
                    # Rotate template
                    center = (new_w // 2, new_h // 2)
                    rotation_matrix = cv2.getRotationMatrix2D(
                        center, rotation, 1.0)
                    rotated_template = cv2.warpAffine(
                        resized_template, rotation_matrix, (new_w, new_h))

                    # Perform template matching
                    for method in config["methods"]:
                        result = cv2.matchTemplate(
                            image, rotated_template, method)
                        _, max_val, _, max_loc = cv2.minMaxLoc(result)

                        if max_val > best_match:
                            best_match = max_val
                            best_location = max_loc
                            best_scale = scale
                            best_rotation = rotation

            if best_match < config["min_threshold"]:
                return None

            # Sub-pixel refinement for better accuracy
            refined_rotation, refined_scale = self._sub_pixel_refinement(
                image, template_img, best_rotation, best_scale, best_location
            )

            # Calculate position offset (center of template relative to image center)
            img_center = (image.shape[1] / 2, image.shape[0] / 2)
            template_center_x = best_location[0] + \
                (template_img.shape[1] * refined_scale) / 2
            template_center_y = best_location[1] + \
                (template_img.shape[0] * refined_scale) / 2

            position_offset = (template_center_x -
                               img_center[0], template_center_y - img_center[1])

            # Calculate image quality metrics and lighting offset
            current_quality = self._calculate_image_quality(gray_image)
            master_quality = template.metadata.get("master_quality", {})
            
            if not master_quality:
                # Calculate it now if not stored
                master_quality = self._calculate_image_quality(template.raw_image)
                template.metadata["master_quality"] = master_quality
            
            lighting_offset = self._calculate_lighting_offset(
                master_quality, current_quality)

            return AlignmentResult(
                success=best_match >= 0.2,
                percent_match=best_match * 100,
                confidence=best_match,
                method_used="template_matching_enhanced",
                position_offset=position_offset,
                rotation_offset=refined_rotation,
                scale_factor=refined_scale,
                instructions={},
                keypoints_matched=1,
                processing_time=0,
                timestamp=str(np.datetime64('now')),
                lighting_offset=lighting_offset
            )

        except Exception as e:
            logger.error(f"Template matching failed: {e}")
            return None

    def _sub_pixel_refinement(self, image: np.ndarray, template: np.ndarray,
                              rotation: float, scale: float, location: Tuple[int, int]) -> Tuple[float, float]:
        """Sub-pixel refinement for rotation and scale accuracy"""
        try:
            # Create a finer search around the best rotation and scale
            rotation_refinement_range = 1.0  # degrees
            scale_refinement_range = 0.01    # scale factor
            refinement_steps = 10

            best_refined_rotation = rotation
            best_refined_scale = scale
            best_refined_match = 0

            for refined_rotation in np.linspace(
                rotation - rotation_refinement_range,
                rotation + rotation_refinement_range,
                refinement_steps
            ):
                for refined_scale in np.linspace(
                    max(0.5, scale - scale_refinement_range),
                    min(2.0, scale + scale_refinement_range),
                    refinement_steps
                ):
                    # Resize and rotate template
                    h, w = template.shape[:2]
                    new_h, new_w = int(
                        h * refined_scale), int(w * refined_scale)
                    if new_h < 10 or new_w < 10 or new_h > image.shape[0] or new_w > image.shape[1]:
                        continue

                    resized_template = cv2.resize(template, (new_w, new_h))
                    center = (new_w // 2, new_h // 2)
                    rotation_matrix = cv2.getRotationMatrix2D(
                        center, refined_rotation, 1.0)
                    rotated_template = cv2.warpAffine(
                        resized_template, rotation_matrix, (new_w, new_h))

                    # Template matching
                    result = cv2.matchTemplate(
                        image, rotated_template, cv2.TM_CCOEFF_NORMED)
                    _, max_val, _, _ = cv2.minMaxLoc(result)

                    if max_val > best_refined_match:
                        best_refined_match = max_val
                        best_refined_rotation = refined_rotation
                        best_refined_scale = refined_scale

            return best_refined_rotation, best_refined_scale

        except Exception as e:
            logger.warning(f"Sub-pixel refinement failed: {e}")
            return rotation, scale

    def _sift_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform SIFT feature-based alignment"""
        try:
            config = self.config["sift"]

            # Extract SIFT features from input image
            kp1, desc1 = self.sift_detector.detectAndCompute(image, None)

            # Get template features
            template_features = template.features.get('sift', {})
            kp2 = template_features.get('keypoints', [])
            desc2 = template_features.get('descriptors')

            if desc2 is None or len(kp1) < config["min_match_count"] or len(kp2) < config["min_match_count"]:
                return None

            # Match features
            matches = self.matcher.knnMatch(desc1, desc2, k=2)

            # Apply ratio test
            good_matches = []
            for match_pair in matches:
                if len(match_pair) == 2:
                    m, n = match_pair
                    if m.distance < config["ratio_threshold"] * n.distance:
                        good_matches.append(m)

            if len(good_matches) < config["min_match_count"]:
                return None

            # Find transformation from TEMPLATE to LIVE IMAGE
            src_pts = np.float32(
                [kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32(
                [kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)

            homography, mask = cv2.findHomography(
                src_pts, dst_pts, cv2.RANSAC, 5.0)

            if homography is None:
                return None

            # Project template corners onto the live image to find its position
            h_template, w_template = template.image.shape[:2]
            template_corners = np.float32([
                [0, 0], [w_template - 1, 0],
                [w_template - 1, h_template - 1], [0, h_template - 1]
            ]).reshape(-1, 1, 2)

            transformed_corners = cv2.perspectiveTransform(
                template_corners, homography)

            # Calculate the center of the detected object in the live image
            detected_center = np.mean(transformed_corners, axis=0).ravel()

            # Calculate the center of the live image
            h_image, w_image = image.shape[:2]
            image_center = np.array([w_image / 2.0, h_image / 2.0])

            # Position offset is the delta between the detected object's center and the image's center
            position_offset = (
                detected_center[0] - image_center[0], detected_center[1] - image_center[1])

            # Calculate alignment metrics
            inliers = np.sum(mask)
            match_ratio = inliers / len(good_matches)
            percent_match = min(100.0, match_ratio * 100)

            # Extract transformation parameters
            rotation_offset = np.arctan2(
                homography[1, 0], homography[0, 0]) * 180 / np.pi
            scale_x = np.sqrt(homography[0, 0]**2 + homography[0, 1]**2)
            scale_y = np.sqrt(homography[1, 0]**2 + homography[1, 1]**2)
            scale_factor = (scale_x + scale_y) / 2

            # Normalize rotation to [-180, 180]
            rotation_offset = ((rotation_offset + 180) % 360) - 180

            return AlignmentResult(
                success=percent_match >= 20,
                percent_match=percent_match,
                confidence=match_ratio,
                method_used="sift_features_enhanced",
                position_offset=position_offset,
                rotation_offset=rotation_offset,
                scale_factor=scale_factor,
                instructions={},
                keypoints_matched=inliers,
                processing_time=0,
                timestamp=str(np.datetime64('now'))
            )

        except Exception as e:
            logger.error(f"SIFT alignment failed: {e}")
            return None

    def _harris_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform Harris corner-based alignment"""
        try:
            config = self.config["harris"]

            # Detect Harris corners in input image
            harris_response = cv2.cornerHarris(image,
                                               config["block_size"],
                                               config["ksize"],
                                               config["k"])
            corners1 = cv2.goodFeaturesToTrack(image,
                                               maxCorners=100,
                                               qualityLevel=config["threshold"],
                                               minDistance=config["min_distance"])

            # Get template corners
            template_features = template.features.get('harris', {})
            corners2 = template_features.get('corners')

            if corners1 is None or corners2 is None or len(corners1) < 5 or len(corners2) < 5:
                return None

            # Match corners using simple distance-based matching
            matches = []
            for i, corner1 in enumerate(corners1):
                best_match = None
                best_distance = float('inf')
                for j, corner2 in enumerate(corners2):
                    distance = np.linalg.norm(corner1[0] - corner2[0])
                    if distance < best_distance and distance < 50:  # 50 pixel threshold
                        best_distance = distance
                        best_match = j
                if best_match is not None:
                    matches.append((i, best_match, best_distance))

            if len(matches) < 5:
                return None

            # Calculate alignment based on corner positions
            matched_corners1 = np.array([corners1[i] for i, _, _ in matches])
            matched_corners2 = np.array([corners2[j] for _, j, _ in matches])

            # Calculate average offset
            offsets = matched_corners1 - matched_corners2
            avg_offset = np.mean(offsets, axis=0)[0]

            # Calculate match percentage based on corner alignment
            distances = [d for _, _, d in matches]
            avg_distance = np.mean(distances)
            max_distance = 50  # Maximum expected distance
            percent_match = max(0, 100 * (1 - avg_distance / max_distance))

            return AlignmentResult(
                success=percent_match >= 20,
                percent_match=percent_match,
                confidence=len(matches) / max(len(corners1), len(corners2)),
                method_used="harris_corners",
                position_offset=(avg_offset[0], avg_offset[1]),
                rotation_offset=0.0,  # Harris doesn't provide rotation
                scale_factor=1.0,
                instructions={},
                keypoints_matched=len(matches),
                processing_time=0,
                timestamp=str(np.datetime64('now'))
            )

        except Exception as e:
            logger.error(f"Harris alignment failed: {e}")
            return None

    def _orb_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform ORB feature-based alignment"""
        try:
            config = self.config["orb"]

            # Extract ORB features from input image
            kp1, desc1 = self.orb_detector.detectAndCompute(image, None)

            # Get template features
            template_features = template.features.get('orb', {})
            kp2 = template_features.get('keypoints', [])
            desc2 = template_features.get('descriptors')

            if desc2 is None or len(kp1) < config["min_match_count"] or len(kp2) < config["min_match_count"]:
                return None

            # Match features
            matches = self.matcher.knnMatch(desc1, desc2, k=2)

            # Apply ratio test
            good_matches = []
            for match_pair in matches:
                if len(match_pair) == 2:
                    m, n = match_pair
                    if m.distance < 0.75 * n.distance:  # ORB ratio threshold
                        good_matches.append(m)

            if len(good_matches) < config["min_match_count"]:
                return None

            # Find transformation from TEMPLATE to LIVE IMAGE
            src_pts = np.float32(
                [kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32(
                [kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)

            homography, mask = cv2.findHomography(
                src_pts, dst_pts, cv2.RANSAC, 5.0)

            if homography is None:
                return None

            # Project template corners onto the live image to find its position
            h_template, w_template = template.image.shape[:2]
            template_corners = np.float32([
                [0, 0], [w_template - 1, 0],
                [w_template - 1, h_template - 1], [0, h_template - 1]
            ]).reshape(-1, 1, 2)

            transformed_corners = cv2.perspectiveTransform(
                template_corners, homography)

            # Calculate the center of the detected object in the live image
            detected_center = np.mean(transformed_corners, axis=0).ravel()

            # Calculate the center of the live image
            h_image, w_image = image.shape[:2]
            image_center = np.array([w_image / 2.0, h_image / 2.0])

            # Position offset is the delta between the detected object's center and the image's center
            position_offset = (
                detected_center[0] - image_center[0], detected_center[1] - image_center[1])

            # Calculate alignment metrics
            inliers = np.sum(mask)
            match_ratio = inliers / len(good_matches)
            percent_match = min(100.0, match_ratio * 100)

            # Extract transformation parameters
            rotation_offset = np.arctan2(
                homography[1, 0], homography[0, 0]) * 180 / np.pi
            scale_x = np.sqrt(homography[0, 0]**2 + homography[0, 1]**2)
            scale_y = np.sqrt(homography[1, 0]**2 + homography[1, 1]**2)
            scale_factor = (scale_x + scale_y) / 2

            return AlignmentResult(
                success=percent_match >= 20,
                percent_match=percent_match,
                confidence=match_ratio,
                method_used="orb_features",
                position_offset=position_offset,
                rotation_offset=rotation_offset,
                scale_factor=scale_factor,
                instructions={},
                keypoints_matched=inliers,
                processing_time=0,
                timestamp=str(np.datetime64('now'))
            )

        except Exception as e:
            logger.error(f"ORB alignment failed: {e}")
            return None

    def _generate_movement_instructions(self, result: AlignmentResult) -> Dict[str, float]:
        """
        Generate CAMERA movement instructions based on alignment result

        Instructions tell how to move the CAMERA to realign the object
        """
        instructions = {}

        # Convert pixel offsets to movement instructions
        # Updated for 540x720 resolution with vertical orientation
        pixel_to_mm = 0.146

        # Position offset represents: "where the object IS relative to calibrated position"
        # Instructions represent: "how to move the CAMERA to FIX the misalignment"
        # Camera must move OPPOSITE to object displacement
        #
        # Example: If position_offset.x = +10 (object drifted RIGHT)
        #          Then moveRight = -10 (move camera LEFT to compensate)
        #
        # Example: If position_offset.y = +10 (object drifted DOWN)
        #          Then moveUp = +10 (move camera UP to compensate)
        #
        # Example: If rotation_offset = +80° (object rotated CCW)
        #          Then rotateCCW = -80° (rotate camera CW to compensate)

        # Horizontal movement (moveRight): camera moves in SAME direction as object drift
        instructions['moveRight'] = result.position_offset[0] * pixel_to_mm

        # Vertical movement (moveUp): camera moves in SAME direction as Y offset
        instructions['moveUp'] = -result.position_offset[1] * pixel_to_mm

        # Rotation (rotateCCW): camera rotates OPPOSITE to object rotation
        instructions['rotateCCW'] = -result.rotation_offset

        # Normalize rotation to [-90, 90] range since 110° CW == -70° CCW
        while instructions['rotateCCW'] > 90:
            instructions['rotateCCW'] -= 180
        while instructions['rotateCCW'] < -90:
            instructions['rotateCCW'] += 180

        # Distance adjustment (moveCloser)
        # Use configured scale_deadzone instead of hardcoded thresholds
        movement_config = self.config.get('movement', {})
        scale_deadzone = movement_config.get('scale_deadzone', 0.02)
        move_closer_gain = movement_config.get('move_closer_gain', 50.0)
        
        scale_deviation = result.scale_factor - 1.0
        
        # Only move if scale deviation exceeds deadzone
        if abs(scale_deviation) > scale_deadzone:
            # Apply deadzone: subtract deadzone from the deviation
            if scale_deviation > 0:
                adjusted_deviation = scale_deviation - scale_deadzone
            else:
                adjusted_deviation = scale_deviation + scale_deadzone
            
            # Negative moveCloser = move away (object too large)
            # Positive moveCloser = move closer (object too small)
            instructions['moveCloser'] = -adjusted_deviation * move_closer_gain
        else:
            instructions['moveCloser'] = 0.0

        # Clamp ranges to reasonable limits
        instructions['moveRight'] = max(-200,
                                        min(200, instructions['moveRight']))
        instructions['moveUp'] = max(-200, min(200, instructions['moveUp']))
        # Increased from ±45° to ±90°
        instructions['rotateCCW'] = max(-90,
                                        min(90, instructions['rotateCCW']))
        instructions['moveCloser'] = max(-100,
                                         min(100, instructions['moveCloser']))

        return instructions

    def save_templates(self, filepath: str) -> bool:
        """Save master templates to file"""
        try:
            templates_data = {}
            for template_id, template in self.master_templates.items():
                # Convert numpy arrays to lists for JSON serialization
                template_dict = {
                    'template_id': template.template_id,
                    'image': template.image.tolist(),
                    # Skip features for now (complex serialization)
                    'features': {},
                    'metadata': template.metadata,
                    'created_at': template.created_at
                }
                templates_data[template_id] = template_dict

            with open(filepath, 'w') as f:
                json.dump(templates_data, f, indent=2)

            logger.info(f"Templates saved to {filepath}")
            return True

        except Exception as e:
            logger.error(f"Failed to save templates: {e}")
            return False

    def load_templates(self, filepath: str) -> bool:
        """Load master templates from file"""
        try:
            if not os.path.exists(filepath):
                logger.warning(f"Template file {filepath} not found")
                return False

            with open(filepath, 'r') as f:
                templates_data = json.load(f)

            for template_id, template_dict in templates_data.items():
                # Convert list back to numpy array
                image = np.array(template_dict['image'], dtype=np.uint8)

                # Re-extract features
                features = self._extract_all_features(image)

                template = MasterTemplate(
                    template_id=template_dict['template_id'],
                    image=image,
                    features=features,
                    metadata=template_dict['metadata'],
                    created_at=template_dict['created_at']
                )

                self.master_templates[template_id] = template

            logger.info(
                f"Loaded {len(templates_data)} templates from {filepath}")
            return True

        except Exception as e:
            logger.error(f"Failed to load templates: {e}")
            return False


# Global alignment detector instance
alignment_detector = AdvancedAlignmentDetector()
