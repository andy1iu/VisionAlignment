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

# Configure logging
logger = logging.getLogger(__name__)

class AlignmentMethod(Enum):
    """Available alignment detection methods"""
    TEMPLATE_MATCHING = "template_matching"
    SIFT_FEATURES = "sift_features"
    HARRIS_CORNERS = "harris_corners"
    ORB_FEATURES = "orb_features"
    HYBRID = "hybrid"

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
    image: np.ndarray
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
        
        # Initialize feature detectors
        self._initialize_detectors()
        
    def _get_default_config(self) -> Dict:
        """Get default configuration parameters"""
        return {
            "template_matching": {
                "methods": [cv2.TM_CCOEFF_NORMED, cv2.TM_CCORR_NORMED],
                "scale_range": (0.5, 1.5),  # Wider scale range to detect larger misalignments
                "scale_steps": 15,  # More scale steps for better accuracy across wider range
                "rotation_range": (-45, 45),  # Wider rotation range to catch larger rotations
                "rotation_steps": 180,  # Finer rotation steps (0.5° resolution)
                "min_threshold": 0.3  # Lower threshold to detect even poorly aligned images
            },
            "sift": {
                "max_features": 1000,  # More features for better accuracy
                "contrast_threshold": 0.02,  # Even lower threshold for more features
                "edge_threshold": 6,  # Lower edge threshold
                "sigma": 1.6,
                "min_match_count": 12,  # Higher minimum for better quality
                "ratio_threshold": 0.7  # Stricter ratio for better matches
            },
            "harris": {
                "block_size": 2,
                "ksize": 3,
                "k": 0.04,
                "threshold": 0.01,
                "min_distance": 10
            },
            "orb": {
                "nfeatures": 1000,
                "scale_factor": 1.2,
                "nlevels": 8,
                "edge_threshold": 31,
                "min_match_count": 15
            },
            "hybrid": {
                "weights": {
                    "template_matching": 0.4,
                    "sift_features": 0.3,
                    "harris_corners": 0.2,
                    "orb_features": 0.1
                },
                "min_confidence": 0.2  # Lower confidence threshold to detect misaligned images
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
            # Preprocess template image
            processed_image = self._preprocess_image(image)
            
            # Extract features for all methods
            features = self._extract_all_features(processed_image)
            
            # Create master template
            master_template = MasterTemplate(
                template_id=template_id,
                image=processed_image,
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
            # Preprocess input image
            processed_image = self._preprocess_image(image)
            master_template = self.master_templates[template_id]
            
            # Perform alignment detection based on method
            if method == AlignmentMethod.HYBRID:
                result = self._hybrid_alignment(processed_image, master_template)
            elif method == AlignmentMethod.TEMPLATE_MATCHING:
                result = self._template_matching_alignment(processed_image, master_template)
            elif method == AlignmentMethod.SIFT_FEATURES:
                result = self._sift_alignment(processed_image, master_template)
            elif method == AlignmentMethod.HARRIS_CORNERS:
                result = self._harris_alignment(processed_image, master_template)
            elif method == AlignmentMethod.ORB_FEATURES:
                result = self._orb_alignment(processed_image, master_template)
            else:
                raise ValueError(f"Unknown alignment method: {method}")
            
            if result:
                # Calculate processing time
                end_time = cv2.getTickCount()
                result.processing_time = (end_time - start_time) / cv2.getTickFrequency()
                
                # Generate movement instructions
                result.instructions = self._generate_movement_instructions(result)
                
                logger.info(f"Alignment detection completed: {result.percent_match:.2f}% match")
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
    
    def _hybrid_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform hybrid alignment using multiple methods"""
        results = []
        weights = self.config["hybrid"]["weights"]
        
        # Template matching
        tm_result = self._template_matching_alignment(image, template)
        if tm_result:
            results.append((tm_result, weights["template_matching"]))
        
        # SIFT features
        sift_result = self._sift_alignment(image, template)
        if sift_result:
            results.append((sift_result, weights["sift_features"]))
        
        # Harris corners
        harris_result = self._harris_alignment(image, template)
        if harris_result:
            results.append((harris_result, weights["harris_corners"]))
        
        # ORB features
        orb_result = self._orb_alignment(image, template)
        if orb_result:
            results.append((orb_result, weights["orb_features"]))
        
        if not results:
            return None
        
        # Weighted combination of results
        total_weight = sum(weight for _, weight in results)
        weighted_match = sum(result.percent_match * weight for result, weight in results) / total_weight
        weighted_confidence = sum(result.confidence * weight for result, weight in results) / total_weight

        # Use the result with highest confidence for position/rotation data
        best_result = max(results, key=lambda x: x[0].confidence)[0]

        return AlignmentResult(
            success=weighted_match >= 20,  # Lower threshold - consider successful if match >= 20%
            percent_match=weighted_match,
            confidence=weighted_confidence,
            method_used="hybrid",
            position_offset=best_result.position_offset,
            rotation_offset=best_result.rotation_offset,
            scale_factor=best_result.scale_factor,
            instructions={},
            keypoints_matched=best_result.keypoints_matched,
            processing_time=0,  # Will be set by caller
            timestamp=str(np.datetime64('now'))
        )
    
    def _template_matching_alignment(self, image: np.ndarray, template: MasterTemplate) -> Optional[AlignmentResult]:
        """Perform template matching alignment"""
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
            
            if best_match < config["min_threshold"]:
                return None
            
            # Sub-pixel refinement for better accuracy
            refined_rotation, refined_scale = self._sub_pixel_refinement(
                image, template_img, best_rotation, best_scale, best_location
            )
            
            # Calculate position offset (center of template relative to image center)
            img_center = (image.shape[1] // 2, image.shape[0] // 2)
            template_center = (best_location[0] + (template_img.shape[1] * refined_scale) // 2,
                             best_location[1] + (template_img.shape[0] * refined_scale) // 2)
            
            position_offset = (template_center[0] - img_center[0], 
                             template_center[1] - img_center[1])
            
            return AlignmentResult(
                success=best_match >= 0.2,  # Lower threshold - detect even poorly aligned images
                percent_match=best_match * 100,
                confidence=best_match,
                method_used="template_matching_enhanced",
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
            scale_refinement_range = 0.01   # scale factor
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
            
            # Calculate homography
            src_pts = np.float32([kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32([kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            
            homography, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
            
            if homography is None:
                return None
            
            # Calculate alignment metrics
            inliers = np.sum(mask)
            match_ratio = inliers / len(good_matches)
            percent_match = min(100.0, match_ratio * 100)
            
            # Extract transformation parameters with improved accuracy
            # For simplicity, we'll use the center point transformation
            h, w = image.shape[:2]
            center = np.array([[[w//2, h//2]]], dtype=np.float32)
            transformed_center = cv2.perspectiveTransform(center, homography)[0][0]
            
            template_center = np.array([template.image.shape[1]//2, template.image.shape[0]//2])
            position_offset = (transformed_center[0] - template_center[0], 
                             transformed_center[1] - template_center[1])
            
            # Improved rotation estimation from homography
            rotation_offset = np.arctan2(homography[1, 0], homography[0, 0]) * 180 / np.pi
            
            # Estimate scale factor from homography
            scale_x = np.sqrt(homography[0, 0]**2 + homography[0, 1]**2)
            scale_y = np.sqrt(homography[1, 0]**2 + homography[1, 1]**2)
            scale_factor = (scale_x + scale_y) / 2  # Average of x and y scales
            
            # Normalize rotation to [-180, 180]
            rotation_offset = ((rotation_offset + 180) % 360) - 180
            
            return AlignmentResult(
                success=percent_match >= 20,  # Lower threshold - consider successful if match >= 20%
                percent_match=percent_match,
                confidence=match_ratio,
                method_used="sift_features_enhanced",
                position_offset=position_offset,
                rotation_offset=rotation_offset,
                scale_factor=scale_factor,  # Now includes scale estimation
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
                success=percent_match >= 20,  # Lower threshold - consider successful if match >= 20%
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
            
            # Calculate homography
            src_pts = np.float32([kp1[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            dst_pts = np.float32([kp2[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)
            
            homography, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
            
            if homography is None:
                return None
            
            # Calculate alignment metrics
            inliers = np.sum(mask)
            match_ratio = inliers / len(good_matches)
            percent_match = min(100.0, match_ratio * 100)
            
            # Extract transformation parameters
            h, w = image.shape[:2]
            center = np.array([[[w//2, h//2]]], dtype=np.float32)
            transformed_center = cv2.perspectiveTransform(center, homography)[0][0]
            
            template_center = np.array([template.image.shape[1]//2, template.image.shape[0]//2])
            position_offset = (transformed_center[0] - template_center[0], 
                             transformed_center[1] - template_center[1])
            
            # Estimate rotation from homography
            rotation_offset = np.arctan2(homography[1, 0], homography[0, 0]) * 180 / np.pi
            
            return AlignmentResult(
                success=percent_match >= 20,  # Lower threshold - consider successful if match >= 20%
                percent_match=percent_match,
                confidence=match_ratio,
                method_used="orb_features",
                position_offset=position_offset,
                rotation_offset=rotation_offset,
                scale_factor=1.0,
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
        # Increased conversion factor to show larger corrections for misaligned images
        pixel_to_mm = 0.5  # Increased from 0.1mm to 0.5mm per pixel

        # Horizontal movement (moveRight)
        instructions['moveRight'] = -result.position_offset[0] * pixel_to_mm

        # Vertical movement (moveUp) - note: Y axis is inverted in image coordinates
        instructions['moveUp'] = result.position_offset[1] * pixel_to_mm

        # Rotation (rotateCCW) - use actual rotation offset directly
        instructions['rotateCCW'] = -result.rotation_offset

        # Distance adjustment (moveCloser) - based on scale factor with wider threshold
        if result.scale_factor < 0.85:  # Wider threshold from 0.95
            instructions['moveCloser'] = (1.0 - result.scale_factor) * 50  # Increased multiplier from 10 to 50
        elif result.scale_factor > 1.15:  # Wider threshold from 1.05
            instructions['moveCloser'] = -(result.scale_factor - 1.0) * 50  # Increased multiplier from 10 to 50
        else:
            instructions['moveCloser'] = 0.0

        # Increase clamp ranges to allow larger corrections for misaligned images
        instructions['moveRight'] = max(-200, min(200, instructions['moveRight']))  # Increased from ±50 to ±200
        instructions['moveUp'] = max(-200, min(200, instructions['moveUp']))  # Increased from ±50 to ±200
        instructions['rotateCCW'] = max(-45, min(45, instructions['rotateCCW']))  # Increased from ±30 to ±45
        instructions['moveCloser'] = max(-100, min(100, instructions['moveCloser']))  # Increased from ±20 to ±100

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

# Global alignment detector instance
alignment_detector = AdvancedAlignmentDetector()
