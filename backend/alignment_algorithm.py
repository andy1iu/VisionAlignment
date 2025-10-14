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
import time
from functools import lru_cache

# Configure logging
logger = logging.getLogger(__name__)

@dataclass
class ImageQualityMetrics:
    """Metrics for assessing image quality"""
    sharpness: float  # Laplacian variance (higher = sharper)
    brightness: float  # Mean intensity
    contrast: float  # Standard deviation of intensity
    noise_level: float  # Estimated noise level
    edge_density: float  # Ratio of edge pixels
    quality_score: float  # Overall quality (0-1)
    warnings: List[str]  # Quality warnings

class AlignmentMethod(Enum):
    """Available alignment detection methods"""
    TEMPLATE_MATCHING = "template_matching"
    HYBRID = "hybrid"
    ECC_ALIGNMENT = "ecc_alignment"
    SIFT_FEATURES = "sift_features"
    ORB_FEATURES = "orb_features"
    HARRIS_CORNERS = "harris_corners"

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

@dataclass
class MasterTemplate:
    """Master template for alignment reference"""
    template_id: str
    image: np.ndarray  # Preprocessed image (with histogram equalization for feature detection)
    raw_image: np.ndarray  # Raw grayscale image (without histogram equalization for ECC)
    features: Dict[str, Any]
    metadata: Dict[str, Any]
    created_at: str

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

        # Performance metrics tracking
        self.performance_metrics = {
            'method_times': {},
            'method_successes': {},
            'total_detections': 0
        }

        # Feature cache for avoiding recomputation
        self._feature_cache = {}
        self._cache_max_size = 10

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
                "min_correlation": 0.5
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
            "movement": {
                "pixel_to_mm": 0.146,
                "pixel_deadzone": 0.5,
                "rotation_deadzone": 0.2,
                "scale_deadzone": 0.02,
                "move_closer_gain": 50.0,
                "translation_max": 200.0,
                "rotation_max": 45.0,
                "move_closer_max": 100.0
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

    def assess_image_quality(self, image: np.ndarray) -> ImageQualityMetrics:
        """
        Assess image quality and provide recommendations
        Returns metrics and warnings for poor quality images
        """
        # Convert to grayscale if needed
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()

        warnings = []

        # 1. Sharpness (Laplacian variance)
        laplacian = cv2.Laplacian(gray, cv2.CV_64F)
        sharpness = laplacian.var()
        if sharpness < 50:
            warnings.append("Image is blurry (low sharpness)")

        # 2. Brightness (mean intensity)
        brightness = gray.mean()
        if brightness < 50:
            warnings.append("Image is too dark")
        elif brightness > 200:
            warnings.append("Image is overexposed")

        # 3. Contrast (standard deviation)
        contrast = gray.std()
        if contrast < 20:
            warnings.append("Image has low contrast")

        # 4. Noise level estimation (using high-frequency content)
        # Apply Gaussian blur and compute difference
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        noise = np.abs(gray.astype(float) - blurred.astype(float))
        noise_level = noise.std()
        if noise_level > 15:
            warnings.append("Image has high noise level")

        # 5. Edge density (ratio of edge pixels)
        edges = cv2.Canny(gray, 50, 150)
        edge_density = np.sum(edges > 0) / edges.size
        if edge_density < 0.05:
            warnings.append("Image has few detectable features")

        # Overall quality score (0-1)
        # Normalize and combine metrics
        sharpness_score = min(1.0, sharpness / 200.0)
        brightness_score = 1.0 - abs(brightness - 127.5) / 127.5
        contrast_score = min(1.0, contrast / 50.0)
        noise_score = max(0.0, 1.0 - noise_level / 20.0)
        edge_score = min(1.0, edge_density / 0.15)

        quality_score = (
            sharpness_score * 0.3 +
            brightness_score * 0.2 +
            contrast_score * 0.2 +
            noise_score * 0.15 +
            edge_score * 0.15
        )

        return ImageQualityMetrics(
            sharpness=sharpness,
            brightness=brightness,
            contrast=contrast,
            noise_level=noise_level,
            edge_density=edge_density,
            quality_score=quality_score,
            warnings=warnings
        )

    def _adaptive_preprocess(self, image: np.ndarray, quality: Optional[ImageQualityMetrics] = None) -> np.ndarray:
        """
        Adaptive preprocessing based on image quality
        Automatically adjusts preprocessing steps based on image characteristics
        """
        # Assess quality if not provided
        if quality is None:
            quality = self.assess_image_quality(image)

        # Convert to grayscale if needed
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()

        # Adaptive Gaussian blur based on noise level
        if quality.noise_level > 10:
            # High noise - use stronger blur
            blur_size = 5
            logger.info(f"High noise detected ({quality.noise_level:.2f}), applying stronger blur")
        elif quality.noise_level > 5:
            # Moderate noise
            blur_size = 3
        else:
            # Low noise - minimal blur
            blur_size = 3

        blurred = cv2.GaussianBlur(gray, (blur_size, blur_size), 0)

        # Adaptive histogram equalization based on contrast
        if quality.contrast < 30:
            # Low contrast - use CLAHE (Contrast Limited Adaptive Histogram Equalization)
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            equalized = clahe.apply(blurred)
            logger.info(f"Low contrast detected ({quality.contrast:.2f}), applying CLAHE")
        elif quality.contrast < 50:
            # Moderate contrast - use standard histogram equalization
            equalized = cv2.equalizeHist(blurred)
        else:
            # Good contrast - no equalization needed
            equalized = blurred

        # Adaptive sharpening based on sharpness
        if quality.sharpness < 100:
            # Low sharpness - apply sharpening
            kernel = np.array([[-1, -1, -1],
                             [-1,  9, -1],
                             [-1, -1, -1]])
            sharpened = cv2.filter2D(equalized, -1, kernel)
            # Blend with original to avoid over-sharpening
            result = cv2.addWeighted(equalized, 0.7, sharpened, 0.3, 0)
            logger.info(f"Low sharpness detected ({quality.sharpness:.2f}), applying sharpening")
        else:
            result = equalized

        return result

    def recommend_alignment_method(self, image: np.ndarray) -> AlignmentMethod:
        """
        Recommend best alignment method based on image characteristics
        Uses image quality metrics to intelligently select the most suitable method
        """
        quality = self.assess_image_quality(image)

        # Decision tree based on image characteristics
        if quality.edge_density > 0.15 and quality.sharpness > 150:
            # High edge density and sharp - feature matching works best
            return AlignmentMethod.SIFT_FEATURES
        elif quality.sharpness < 50:
            # Blurry image - template matching is more robust
            return AlignmentMethod.TEMPLATE_MATCHING
        elif quality.contrast < 30:
            # Low contrast - ECC is more robust to contrast changes
            return AlignmentMethod.ECC_ALIGNMENT
        elif quality.noise_level > 15:
            # Noisy image - ORB is more noise-resistant than SIFT
            return AlignmentMethod.ORB_FEATURES
        else:
            # Good quality - use hybrid for best accuracy
            return AlignmentMethod.HYBRID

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

            # Create master template
            master_template = MasterTemplate(
                template_id=template_id,
                image=processed_image,
                raw_image=raw_gray,
                features=features,
                metadata=metadata or {},
                created_at=str(np.datetime64('now'))
            )

            self.master_templates[template_id] = master_template
            logger.info(f"Added master template: {template_id}")
            return True

        except Exception as e:
            logger.error(f"Failed to add master template {template_id}: {e}")
            return False
    
    def detect_alignment(self, image: np.ndarray, template_id: str,
                         method: Optional[AlignmentMethod] = None,
                         adaptive_preprocessing: bool = True) -> Optional[AlignmentResult]:
        """
        Detect alignment between input image and master template

        Args:
            image: Input image to analyze (BGR format)
            template_id: ID of the master template to match against
            method: Alignment detection method to use (None = auto-select)
            adaptive_preprocessing: If True, use adaptive preprocessing based on image quality

        Returns:
            AlignmentResult or None if detection failed
        """
        if template_id not in self.master_templates:
            logger.error(f"Template {template_id} not found")
            return None

        # Assess image quality first
        quality = self.assess_image_quality(image)
        if quality.warnings:
            logger.warning(f"Image quality issues detected: {', '.join(quality.warnings)}")

        # Auto-select method if not provided
        if method is None:
            method = self.recommend_alignment_method(image)
            logger.info(f"Auto-selected alignment method: {method.value} (quality score: {quality.quality_score:.2f})")

        start_time = time.time()

        try:
            master_template = self.master_templates[template_id]

            # ECC alignment needs the raw image (without histogram equalization)
            # Other methods benefit from preprocessing
            if method == AlignmentMethod.ECC_ALIGNMENT:
                result = self._ecc_alignment(image, master_template)
            else:
                # Use adaptive preprocessing if enabled
                if adaptive_preprocessing:
                    processed_image = self._adaptive_preprocess(image, quality)
                else:
                    processed_image = self._preprocess_image(image)

                # Perform alignment detection based on method
                if method == AlignmentMethod.HYBRID:
                    result = self._hybrid_alignment(image, processed_image, master_template)
                elif method == AlignmentMethod.TEMPLATE_MATCHING:
                    result = self._template_matching_alignment(processed_image, master_template)
                elif method == AlignmentMethod.SIFT_FEATURES:
                    result = self._sift_alignment(processed_image, master_template)
                elif method == AlignmentMethod.ORB_FEATURES:
                    result = self._orb_alignment(processed_image, master_template)
                elif method == AlignmentMethod.HARRIS_CORNERS:
                    result = self._harris_alignment(processed_image, master_template)
                else:
                    raise ValueError(f"Unknown alignment method: {method}")

            if result:
                # Calculate processing time
                end_time = time.time()
                result.processing_time = end_time - start_time

                # Track performance metrics
                method_name = method.value
                if method_name not in self.performance_metrics['method_times']:
                    self.performance_metrics['method_times'][method_name] = []
                    self.performance_metrics['method_successes'][method_name] = 0

                self.performance_metrics['method_times'][method_name].append(result.processing_time)
                self.performance_metrics['method_successes'][method_name] += 1
                self.performance_metrics['total_detections'] += 1

                # Generate movement instructions
                result.instructions = self._generate_movement_instructions(result)

                logger.info(f"Alignment detection completed: {result.percent_match:.2f}% match, {result.processing_time*1000:.1f}ms")
                return result

        except Exception as e:
            logger.error(f"Alignment detection failed: {e}")

        return None
    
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
                contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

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

            logger.info(f"Contour-based rotation candidates: {[f'{c:.1f}°' for c in normalized_candidates]}")
            return normalized_candidates

        except Exception as e:
            logger.warning(f"Contour-based rotation estimation failed: {e}")
            return None
    
    def _extract_all_features(self, image: np.ndarray) -> Dict[str, Any]:
        """Extract features using all available methods"""
        features = {}
        
        # SIFT features
        try:
            kp_sift, desc_sift = self.sift_detector.detectAndCompute(image, None)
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

    def _ecc_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform alignment using ECC (Enhanced Correlation Coefficient)"""
        try:
            config = self.config["ecc"]

            # Preprocess input image
            processed_image = self._preprocess_for_ecc(image)

            # Use the raw grayscale template (without histogram equalization) for ECC
            # Histogram equalization destroys spatial alignment information
            raw_template = template.raw_image

            # Apply the same ECC preprocessing to the raw template
            blur_kernel = config.get("pre_blur_kernel", (5, 5))
            if blur_kernel and blur_kernel[0] > 0 and blur_kernel[1] > 0:
                blurred_template = cv2.GaussianBlur(raw_template, blur_kernel, 0)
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
            rotation_candidates = self._estimate_rotation_from_contours(image, template.raw_image)

            criteria = (
                cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT,
                config.get("max_iterations", 100),
                config.get("epsilon", 1e-6)
            )

            # Try ECC with different initial rotation estimates and pick the best one
            best_correlation = -1
            best_warp_matrix = None
            best_candidate = None

            # Determine which candidates to try
            candidates_to_try = []
            if rotation_candidates is not None and isinstance(rotation_candidates, list):
                # Try all contour-based candidates for large rotations
                candidates_to_try = [c for c in rotation_candidates if abs(c) > 5.0]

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

                    if correlation > best_correlation:
                        best_correlation = correlation
                        best_warp_matrix = test_warp
                        best_candidate = candidate

                except cv2.error:
                    continue

            if best_warp_matrix is None:
                logger.warning(f"ECC alignment failed for all rotation candidates")
                return None

            warp_matrix = best_warp_matrix
            correlation = best_correlation

            if best_candidate is not None:
                logger.info(f"Best ECC result with rotation init: {best_candidate:.2f}° (correlation: {correlation:.3f})")
            else:
                logger.info(f"Best ECC result with identity init (correlation: {correlation:.3f})")

            if motion == cv2.MOTION_HOMOGRAPHY:
                warp_subset = warp_matrix[:2, :]
            else:
                warp_subset = warp_matrix

            rotation = math.degrees(math.atan2(warp_subset[1, 0], warp_subset[0, 0]))
            tx = warp_subset[0, 2]
            ty = warp_subset[1, 2]

            # For large rotations with poor ECC correlation, prefer candidates with larger absolute values
            # (ECC often fails on large rotations and settles on a small rotation)
            if correlation < 0.3 and rotation_candidates is not None and isinstance(rotation_candidates, list):
                # If the ECC result is much smaller than available candidates, use the largest candidate
                max_candidate = max(rotation_candidates, key=abs)

                if abs(max_candidate) > abs(rotation) + 30:
                    logger.info(f"Low ECC correlation ({correlation:.3f}), using largest rotation candidate: {max_candidate:.2f}° instead of ECC: {rotation:.2f}°")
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
                    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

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
                position_offset = (actual_translation[0], actual_translation[1])
                logger.info(f"Using contour-based centers: template={template_center}, image={image_center}, translation=({position_offset[0]:.1f}, {position_offset[1]:.1f})")
            else:
                # For small rotations or if contour detection fails, use ECC translation directly
                position_offset = (tx, ty)
                logger.info(f"Using ECC translation directly: ({tx:.1f}, {ty:.1f})")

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
                timestamp=str(np.datetime64('now'))
            )

        except Exception as e:
            logger.error(f"ECC alignment failed: {e}")
            return None
    
    def _hybrid_alignment(self, raw_image: np.ndarray, processed_image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform hybrid alignment using multiple methods"""
        results = []
        weights = self.config["hybrid"]["weights"]

        ecc_result = self._ecc_alignment(raw_image, template)
        if ecc_result:
            results.append((ecc_result, weights.get("ecc_alignment", 0.0)))

        tm_result = self._template_matching_alignment(processed_image, template)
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

        weighted_match = sum(result.percent_match * weight for (result, _), weight in zip(results, weight_values)) / total_weight
        weighted_confidence = sum(result.confidence * weight for (result, _), weight in zip(results, weight_values)) / total_weight

        if ecc_result and ecc_result in [r for r, _ in results]:
            pose_result = ecc_result
        elif tm_result and tm_result in [r for r, _ in results]:
            pose_result = tm_result
        else:
            pose_result = max(results, key=lambda x: x[0].confidence)[0]

        return AlignmentResult(
            success=weighted_match >= 20,
            percent_match=weighted_match,
            confidence=weighted_confidence,
            method_used="hybrid",
            position_offset=pose_result.position_offset,
            rotation_offset=pose_result.rotation_offset,
            scale_factor=pose_result.scale_factor,
            instructions={},
            keypoints_matched=pose_result.keypoints_matched,
            processing_time=0,  # Will be set by caller
            timestamp=str(np.datetime64('now'))
        )
    
    def _template_matching_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform optimized template matching alignment with pyramid search and early termination"""
        try:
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

            # OPTIMIZATION 1: Pyramid/Coarse-to-Fine Search
            # Start with coarse search, then refine around best matches
            coarse_scale_steps = max(3, scale_steps // 2)
            coarse_rotation_steps = max(15, rotation_steps // 6)

            # Coarse search with fewer steps
            coarse_scales = np.linspace(scale_range[0], scale_range[1], coarse_scale_steps)
            coarse_rotations = np.linspace(rotation_range[0], rotation_range[1], coarse_rotation_steps)

            for scale in coarse_scales:
                # Resize template
                h, w = template_img.shape
                new_h, new_w = int(h * scale), int(w * scale)
                if new_h < 10 or new_w < 10 or new_h > image.shape[0] or new_w > image.shape[1]:
                    continue

                resized_template = cv2.resize(template_img, (new_w, new_h))

                # Multi-rotation template matching
                for rotation in coarse_rotations:
                    # Rotate template
                    center = (new_w // 2, new_h // 2)
                    rotation_matrix = cv2.getRotationMatrix2D(center, rotation, 1.0)
                    rotated_template = cv2.warpAffine(resized_template, rotation_matrix, (new_w, new_h))

                    # Perform template matching
                    for method in config["methods"]:
                        result = cv2.matchTemplate(image, rotated_template, method)
                        _, max_val, _, max_loc = cv2.minMaxLoc(result)

                        if max_val > best_match:
                            best_match = max_val
                            best_location = max_loc
                            best_scale = scale
                            best_rotation = rotation

                    # OPTIMIZATION 2: Early Termination
                    # If we found a very high confidence match (>95%), stop searching
                    if best_match > 0.95:
                        logger.info(f"Early termination: High confidence match found ({best_match:.3f})")
                        break

                if best_match > 0.95:
                    break

            # OPTIMIZATION 3: Refinement around best match
            # Only do fine search around the best coarse match if confidence is moderate
            if 0.3 < best_match < 0.95:
                # Define narrow search range around best match
                scale_delta = (scale_range[1] - scale_range[0]) / (2 * coarse_scale_steps)
                rotation_delta = (rotation_range[1] - rotation_range[0]) / (2 * coarse_rotation_steps)

                fine_scales = np.linspace(
                    max(scale_range[0], best_scale - scale_delta),
                    min(scale_range[1], best_scale + scale_delta),
                    5
                )
                fine_rotations = np.linspace(
                    max(rotation_range[0], best_rotation - rotation_delta),
                    min(rotation_range[1], best_rotation + rotation_delta),
                    11
                )

                for scale in fine_scales:
                    h, w = template_img.shape
                    new_h, new_w = int(h * scale), int(w * scale)
                    if new_h < 10 or new_w < 10 or new_h > image.shape[0] or new_w > image.shape[1]:
                        continue

                    resized_template = cv2.resize(template_img, (new_w, new_h))

                    for rotation in fine_rotations:
                        center = (new_w // 2, new_h // 2)
                        rotation_matrix = cv2.getRotationMatrix2D(center, rotation, 1.0)
                        rotated_template = cv2.warpAffine(resized_template, rotation_matrix, (new_w, new_h))

                        for method in config["methods"]:
                            result = cv2.matchTemplate(image, rotated_template, method)
                            _, max_val, _, max_loc = cv2.minMaxLoc(result)

                            if max_val > best_match:
                                best_match = max_val
                                best_location = max_loc
                                best_scale = scale
                                best_rotation = rotation

            if best_match < config["min_threshold"]:
                logger.info(f"Template matching failed: best match {best_match:.3f} < threshold {config['min_threshold']}")
                return None

            # OPTIMIZATION 4: Conditional sub-pixel refinement
            # Only do expensive sub-pixel refinement if match is good but not perfect
            if 0.5 < best_match < 0.98:
                refined_rotation, refined_scale = self._sub_pixel_refinement(
                    image, template_img, best_rotation, best_scale, best_location
                )
            else:
                refined_rotation = best_rotation
                refined_scale = best_scale

            # Calculate position offset (center of template relative to image center)
            img_center = (image.shape[1] / 2, image.shape[0] / 2)
            template_center_x = best_location[0] + (template_img.shape[1] * refined_scale) / 2
            template_center_y = best_location[1] + (template_img.shape[0] * refined_scale) / 2

            position_offset = (template_center_x - img_center[0], template_center_y - img_center[1])

            return AlignmentResult(
                success=best_match >= 0.2,
                percent_match=best_match * 100,
                confidence=best_match,
                method_used="template_matching_optimized",
                position_offset=position_offset,
                rotation_offset=refined_rotation,
                scale_factor=refined_scale,
                instructions={},
                keypoints_matched=1,
                processing_time=0,
                timestamp=str(np.datetime64('now'))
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
                    new_h, new_w = int(h * refined_scale), int(w * refined_scale)
                    if new_h < 10 or new_w < 10 or new_h > image.shape[0] or new_w > image.shape[1]:
                        continue
                    
                    resized_template = cv2.resize(template, (new_w, new_h))
                    center = (new_w // 2, new_h // 2)
                    rotation_matrix = cv2.getRotationMatrix2D(center, refined_rotation, 1.0)
                    rotated_template = cv2.warpAffine(resized_template, rotation_matrix, (new_w, new_h))
                    
                    # Template matching
                    result = cv2.matchTemplate(image, rotated_template, cv2.TM_CCOEFF_NORMED)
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
            src_pts = np.float32([kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32([kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            
            homography, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
            
            if homography is None:
                return None
            
            # Project template corners onto the live image to find its position
            h_template, w_template = template.image.shape[:2]
            template_corners = np.float32([
                [0, 0], [w_template - 1, 0], 
                [w_template - 1, h_template - 1], [0, h_template - 1]
            ]).reshape(-1, 1, 2)
            
            transformed_corners = cv2.perspectiveTransform(template_corners, homography)
            
            # Calculate the center of the detected object in the live image
            detected_center = np.mean(transformed_corners, axis=0).ravel()
            
            # Calculate the center of the live image
            h_image, w_image = image.shape[:2]
            image_center = np.array([w_image / 2.0, h_image / 2.0])
            
            # Position offset is the delta between the detected object's center and the image's center
            position_offset = (detected_center[0] - image_center[0], detected_center[1] - image_center[1])

            # Calculate alignment metrics
            inliers = np.sum(mask)
            match_ratio = inliers / len(good_matches)
            percent_match = min(100.0, match_ratio * 100)
            
            # Extract transformation parameters
            rotation_offset = np.arctan2(homography[1, 0], homography[0, 0]) * 180 / np.pi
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
            src_pts = np.float32([kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32([kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            
            homography, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
            
            if homography is None:
                return None
            
            # Project template corners onto the live image to find its position
            h_template, w_template = template.image.shape[:2]
            template_corners = np.float32([
                [0, 0], [w_template - 1, 0], 
                [w_template - 1, h_template - 1], [0, h_template - 1]
            ]).reshape(-1, 1, 2)
            
            transformed_corners = cv2.perspectiveTransform(template_corners, homography)
            
            # Calculate the center of the detected object in the live image
            detected_center = np.mean(transformed_corners, axis=0).ravel()
            
            # Calculate the center of the live image
            h_image, w_image = image.shape[:2]
            image_center = np.array([w_image / 2.0, h_image / 2.0])
            
            # Position offset is the delta between the detected object's center and the image's center
            position_offset = (detected_center[0] - image_center[0], detected_center[1] - image_center[1])

            # Calculate alignment metrics
            inliers = np.sum(mask)
            match_ratio = inliers / len(good_matches)
            percent_match = min(100.0, match_ratio * 100)
            
            # Extract transformation parameters
            rotation_offset = np.arctan2(homography[1, 0], homography[0, 0]) * 180 / np.pi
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
        """Generate movement instructions based on alignment result"""
        instructions = {}

        # Convert pixel offsets to movement instructions
        # Updated for 540x720 resolution with vertical orientation
        pixel_to_mm = 0.146

        # Position offset represents: "where the object IS relative to template position"
        # Instructions represent: "how to move the object to match template"
        # These have OPPOSITE signs
        #
        # Example: If position_offset.x = +10 (object is 10px to the RIGHT of where it should be)
        #          Then moveRight = -10 (move LEFT to correct)
        #
        # Example: If position_offset.y = -10 (object is 10px ABOVE where it should be, negative Y)
        #          Then moveUp = +10 (move DOWN/away to correct, positive moveUp)

        # Horizontal movement (moveRight): negate the offset
        instructions['moveRight'] = -result.position_offset[0] * pixel_to_mm

        # Vertical movement (moveUp): negate the offset (Y axis is already in correct direction)
        instructions['moveUp'] = -result.position_offset[1] * pixel_to_mm

        # Rotation (rotateCCW): negate the offset
        instructions['rotateCCW'] = -result.rotation_offset

        # Normalize rotation to [-90, 90] range since 110° CW == -70° CCW
        while instructions['rotateCCW'] > 90:
            instructions['rotateCCW'] -= 180
        while instructions['rotateCCW'] < -90:
            instructions['rotateCCW'] += 180

        # Distance adjustment (moveCloser)
        if result.scale_factor < 0.85:
            instructions['moveCloser'] = (1.0 - result.scale_factor) * 50
        elif result.scale_factor > 1.15:
            instructions['moveCloser'] = -(result.scale_factor - 1.0) * 50
        else:
            instructions['moveCloser'] = 0.0

        # Clamp ranges to reasonable limits
        instructions['moveRight'] = max(-200, min(200, instructions['moveRight']))
        instructions['moveUp'] = max(-200, min(200, instructions['moveUp']))
        instructions['rotateCCW'] = max(-90, min(90, instructions['rotateCCW']))  # Increased from ±45° to ±90°
        instructions['moveCloser'] = max(-100, min(100, instructions['moveCloser']))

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
                    'features': {},  # Skip features for now (complex serialization)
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

            logger.info(f"Loaded {len(templates_data)} templates from {filepath}")
            return True

        except Exception as e:
            logger.error(f"Failed to load templates: {e}")
            return False

    def get_performance_metrics(self) -> Dict[str, Any]:
        """
        Get performance metrics for all alignment methods
        Returns statistics about method usage, success rates, and timing
        """
        metrics = {
            'total_detections': self.performance_metrics['total_detections'],
            'methods': {}
        }

        for method_name, times in self.performance_metrics['method_times'].items():
            if times:
                successes = self.performance_metrics['method_successes'][method_name]
                metrics['methods'][method_name] = {
                    'count': len(times),
                    'successes': successes,
                    'avg_time_ms': np.mean(times) * 1000,
                    'min_time_ms': np.min(times) * 1000,
                    'max_time_ms': np.max(times) * 1000,
                    'std_time_ms': np.std(times) * 1000 if len(times) > 1 else 0
                }

        return metrics

    def print_performance_report(self):
        """Print a formatted performance report"""
        metrics = self.get_performance_metrics()

        print("\n" + "="*80)
        print("ALIGNMENT ALGORITHM PERFORMANCE REPORT")
        print("="*80)
        print(f"\nTotal Detections: {metrics['total_detections']}")

        if metrics['methods']:
            print("\nMethod Performance:")
            print(f"{'Method':<30} {'Count':>8} {'Avg Time':>12} {'Min/Max':>20}")
            print("-"*80)

            for method_name, data in metrics['methods'].items():
                print(f"{method_name:<30} {data['count']:>8} "
                      f"{data['avg_time_ms']:>10.1f}ms "
                      f"{data['min_time_ms']:>8.1f}/{data['max_time_ms']:<8.1f}ms")
        else:
            print("\nNo performance data available yet.")

        print("="*80)

# Global alignment detector instance
alignment_detector = AdvancedAlignmentDetector()
