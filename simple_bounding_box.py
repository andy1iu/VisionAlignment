#!/usr/bin/env python3
"""
Simple and Fast Bounding Box Detection
Uses basic CV techniques for quick object detection and bounding box generation
"""

import cv2
import numpy as np
from typing import List, Tuple, Optional, Dict, Any
from concurrent.futures import ThreadPoolExecutor, as_completed

class SimpleBoundingBoxDetector:
    """
    Lightweight bounding box detector using basic computer vision techniques
    Much faster than complex alignment algorithms for simple object detection
    Now includes ROI support and multi-scale detection
    """

    def __init__(self, config: Optional[Dict] = None):
        self.config = config or self._get_default_config()
        self.detection_cache = {}  # Cache for ROI-based detection
        
    def _get_default_config(self) -> Dict:
        """Get default configuration for simple detection - optimized for small objects like pens"""
        return {
            "contour_detection": {
                "min_area": 100,  # Much smaller minimum area for pens
                "max_area": 100000,  # Larger maximum area
                "approximation_epsilon": 0.01,  # More precise contour approximation
                "hierarchy_mode": cv2.RETR_EXTERNAL  # Only external contours
            },
            "edge_detection": {
                "canny_low": 30,  # Lower threshold to catch more edges
                "canny_high": 100,  # Lower high threshold
                "gaussian_blur": (3, 3)  # Less blur to preserve details
            },
            "color_segmentation": {
                "hsv_ranges": [
                    # Define color ranges for different objects - more inclusive
                    {"name": "blue", "lower": (100, 30, 30), "upper": (130, 255, 255)},
                    {"name": "red", "lower": (0, 30, 30), "upper": (10, 255, 255)},
                    {"name": "green", "lower": (40, 30, 30), "upper": (80, 255, 255)},
                    {"name": "black", "lower": (0, 0, 0), "upper": (180, 255, 50)},  # Dark objects
                    {"name": "white", "lower": (0, 0, 200), "upper": (180, 30, 255)},  # Light objects
                ]
            },
            "template_matching": {
                "methods": [cv2.TM_CCOEFF_NORMED],
                "threshold": 0.4,  # Lower threshold for better detection
                "scale_range": (0.5, 2.0),  # Wider scale range
                "scale_steps": 8
            },
            "morphology": {
                "kernel_size": (3, 3),  # Smaller kernel for small objects
                "iterations": 1
            },
            "nms": {
                "iou_threshold": 0.4,  # Intersection over Union threshold for NMS
                "confidence_threshold": 0.3  # Minimum confidence to consider
            }
        }

    def _compute_iou(self, box1: Tuple[int, int, int, int], box2: Tuple[int, int, int, int]) -> float:
        """
        Compute Intersection over Union (IoU) between two bounding boxes
        Boxes are in format (x1, y1, x2, y2)
        """
        # Get coordinates
        x1_1, y1_1, x2_1, y2_1 = box1
        x1_2, y1_2, x2_2, y2_2 = box2

        # Calculate intersection area
        x_left = max(x1_1, x1_2)
        y_top = max(y1_1, y1_2)
        x_right = min(x2_1, x2_2)
        y_bottom = min(y2_1, y2_2)

        if x_right < x_left or y_bottom < y_top:
            return 0.0

        intersection_area = (x_right - x_left) * (y_bottom - y_top)

        # Calculate union area
        box1_area = (x2_1 - x1_1) * (y2_1 - y1_1)
        box2_area = (x2_2 - x1_2) * (y2_2 - y1_2)
        union_area = box1_area + box2_area - intersection_area

        if union_area == 0:
            return 0.0

        return intersection_area / union_area

    def _apply_nms(self, objects: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Apply Non-Maximum Suppression to remove duplicate/overlapping detections
        """
        if not objects:
            return []

        config = self.config.get("nms", {})
        iou_threshold = config.get("iou_threshold", 0.4)

        # Sort objects by confidence (if available) or area
        sorted_objects = sorted(
            objects,
            key=lambda x: x.get('confidence', x.get('area', 0) / 10000.0),
            reverse=True
        )

        keep = []

        while sorted_objects:
            # Take the object with highest confidence
            current = sorted_objects.pop(0)
            keep.append(current)

            # Remove all objects that overlap significantly with current
            filtered_objects = []
            for obj in sorted_objects:
                iou = self._compute_iou(current['bbox'], obj['bbox'])
                if iou < iou_threshold:
                    filtered_objects.append(obj)

            sorted_objects = filtered_objects

        return keep

    def detect_objects_contours(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect objects using contour detection - optimized for small objects like pens
        """
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        
        # Apply Gaussian blur (less blur for small objects)
        blurred = cv2.GaussianBlur(gray, self.config["edge_detection"]["gaussian_blur"], 0)
        
        # Edge detection with lower thresholds
        edges = cv2.Canny(blurred, 
                         self.config["edge_detection"]["canny_low"],
                         self.config["edge_detection"]["canny_high"])
        
        # Apply morphological operations to connect broken edges
        kernel = np.ones(self.config["morphology"]["kernel_size"], np.uint8)
        edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel, 
                               iterations=self.config["morphology"]["iterations"])
        
        # Find contours
        contours, _ = cv2.findContours(edges, 
                                     self.config["contour_detection"]["hierarchy_mode"],
                                     cv2.CHAIN_APPROX_SIMPLE)
        
        objects = []
        for contour in contours:
            area = cv2.contourArea(contour)
            min_area = self.config["contour_detection"]["min_area"]
            max_area = self.config["contour_detection"]["max_area"]
            
            if min_area < area < max_area:
                # Get bounding rectangle
                x, y, w, h = cv2.boundingRect(contour)
                
                # Filter by aspect ratio (pens are typically long and thin)
                aspect_ratio = w / h if h > 0 else 0
                
                # Skip very square objects (likely noise)
                if aspect_ratio < 0.1 or aspect_ratio > 10:
                    continue
                
                # Calculate center
                center_x = x + w // 2
                center_y = y + h // 2
                
                # Calculate perimeter for additional filtering
                perimeter = cv2.arcLength(contour, True)
                
                objects.append({
                    "bbox": (x, y, x + w, y + h),
                    "center": (center_x, center_y),
                    "size": (w, h),
                    "area": area,
                    "aspect_ratio": aspect_ratio,
                    "perimeter": perimeter,
                    "method": "contour_detection"
                })
        
        return objects
    
    def detect_objects_blob(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect objects using blob detection - good for small objects like pens
        """
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        
        # Set up SimpleBlobDetector parameters
        params = cv2.SimpleBlobDetector_Params()
        
        # Filter by area
        params.filterByArea = True
        params.minArea = 50  # Very small minimum area
        params.maxArea = 5000  # Reasonable maximum for pens
        
        # Filter by circularity (pens are not very circular)
        params.filterByCircularity = False
        
        # Filter by convexity
        params.filterByConvexity = False
        
        # Filter by inertia (elongated objects like pens)
        params.filterByInertia = True
        params.minInertiaRatio = 0.1  # Allow very elongated objects
        params.maxInertiaRatio = 0.9
        
        # Create detector
        detector = cv2.SimpleBlobDetector_create(params)
        
        # Detect blobs
        keypoints = detector.detect(gray)
        
        objects = []
        for kp in keypoints:
            x = int(kp.pt[0])
            y = int(kp.pt[1])
            size = int(kp.size)
            
            # Create bounding box around blob
            half_size = size // 2
            x1 = max(0, x - half_size)
            y1 = max(0, y - half_size)
            x2 = min(image.shape[1], x + half_size)
            y2 = min(image.shape[0], y + half_size)
            
            objects.append({
                "bbox": (x1, y1, x2, y2),
                "center": (x, y),
                "size": (x2 - x1, y2 - y1),
                "area": kp.size * kp.size * 3.14159,  # Approximate area
                "blob_size": kp.size,
                "method": "blob_detection"
            })
        
        return objects
    
    def detect_objects_adaptive_threshold(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect objects using adaptive thresholding - good for objects with varying lighting
        """
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        
        # Apply adaptive threshold
        thresh = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, 
                                      cv2.THRESH_BINARY, 11, 2)
        
        # Invert the image (we want dark objects on light background)
        thresh = cv2.bitwise_not(thresh)
        
        # Apply morphological operations to clean up
        kernel = np.ones((2, 2), np.uint8)
        thresh = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)
        thresh = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel)
        
        # Find contours
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        objects = []
        for contour in contours:
            area = cv2.contourArea(contour)
            
            # Very permissive area range for small objects
            if 20 < area < 20000:
                x, y, w, h = cv2.boundingRect(contour)
                
                # Calculate aspect ratio
                aspect_ratio = w / h if h > 0 else 0
                
                # Accept any reasonable aspect ratio
                if 0.05 < aspect_ratio < 20:
                    center_x = x + w // 2
                    center_y = y + h // 2
                    
                    objects.append({
                        "bbox": (x, y, x + w, y + h),
                        "center": (center_x, center_y),
                        "size": (w, h),
                        "area": area,
                        "aspect_ratio": aspect_ratio,
                        "method": "adaptive_threshold"
                    })
        
        return objects
    
    def detect_objects_color(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect objects using color segmentation
        """
        # Convert to HSV for better color detection
        hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
        
        objects = []
        color_ranges = self.config["color_segmentation"]["hsv_ranges"]
        
        for color_range in color_ranges:
            # Create mask for this color range
            lower = np.array(color_range["lower"])
            upper = np.array(color_range["upper"])
            mask = cv2.inRange(hsv, lower, upper)
            
            # Apply morphological operations to clean up mask
            kernel = np.ones((5, 5), np.uint8)
            mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
            mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
            
            # Find contours in mask
            contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            
            for contour in contours:
                area = cv2.contourArea(contour)
                if area > self.config["contour_detection"]["min_area"]:
                    x, y, w, h = cv2.boundingRect(contour)
                    
                    objects.append({
                        "bbox": (x, y, x + w, y + h),
                        "center": (x + w // 2, y + h // 2),
                        "size": (w, h),
                        "area": area,
                        "color": color_range["name"],
                        "method": "color_segmentation"
                    })
        
        return objects
    
    def detect_objects_template(self, image: np.ndarray, template: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect objects using simple template matching
        """
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        template_gray = cv2.cvtColor(template, cv2.COLOR_BGR2GRAY)
        
        objects = []
        config = self.config["template_matching"]
        
        # Try different scales
        scales = np.linspace(config["scale_range"][0], config["scale_range"][1], config["scale_steps"])
        
        for scale in scales:
            # Resize template
            h, w = template_gray.shape
            new_h, new_w = int(h * scale), int(w * scale)
            
            if new_h < 10 or new_w < 10 or new_h > gray.shape[0] or new_w > gray.shape[1]:
                continue
                
            resized_template = cv2.resize(template_gray, (new_w, new_h))
            
            # Template matching
            for method in config["methods"]:
                result = cv2.matchTemplate(gray, resized_template, method)
                locations = np.where(result >= config["threshold"])
                
                for pt in zip(*locations[::-1]):
                    x, y = pt
                    objects.append({
                        "bbox": (x, y, x + new_w, y + new_h),
                        "center": (x + new_w // 2, y + new_h // 2),
                        "size": (new_w, new_h),
                        "area": new_w * new_h,
                        "scale": scale,
                        "confidence": result[y, x],
                        "method": "template_matching"
                    })
        
        return objects

    def detect_objects_hough_lines(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect rectangular objects using Hough line detection
        Good for detecting objects with clear edges
        """
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        # Apply Gaussian blur
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)

        # Edge detection
        edges = cv2.Canny(blurred, 50, 150, apertureSize=3)

        # Detect lines using Hough transform
        lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=50,
                                minLineLength=30, maxLineGap=10)

        if lines is None:
            return []

        # Group lines into potential rectangles
        # This is a simplified approach - group nearby parallel lines
        horizontal_lines = []
        vertical_lines = []

        for line in lines:
            x1, y1, x2, y2 = line[0]
            angle = np.arctan2(y2 - y1, x2 - x1) * 180 / np.pi

            # Classify as horizontal or vertical
            if abs(angle) < 30 or abs(angle) > 150:  # Horizontal
                horizontal_lines.append((x1, y1, x2, y2))
            elif 60 < abs(angle) < 120:  # Vertical
                vertical_lines.append((x1, y1, x2, y2))

        objects = []

        # Try to find rectangles from line intersections
        # Simplified: just use bounding boxes of detected lines
        if horizontal_lines or vertical_lines:
            all_points = []
            for line in horizontal_lines + vertical_lines:
                x1, y1, x2, y2 = line
                all_points.extend([(x1, y1), (x2, y2)])

            if all_points:
                points = np.array(all_points)
                x_min, y_min = points.min(axis=0)
                x_max, y_max = points.max(axis=0)

                area = (x_max - x_min) * (y_max - y_min)
                if 100 < area < 100000:
                    objects.append({
                        "bbox": (x_min, y_min, x_max, y_max),
                        "center": ((x_min + x_max) // 2, (y_min + y_max) // 2),
                        "size": (x_max - x_min, y_max - y_min),
                        "area": area,
                        "method": "hough_lines",
                        "confidence": 0.6
                    })

        return objects

    def detect_objects_refined_contours(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect objects using refined contour detection with polygon approximation
        Better for detecting objects with clear shapes
        """
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        # Apply bilateral filter to preserve edges while reducing noise
        bilateral = cv2.bilateralFilter(gray, 9, 75, 75)

        # Edge detection with adaptive threshold
        binary = cv2.adaptiveThreshold(bilateral, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                        cv2.THRESH_BINARY_INV, 11, 2)

        # Morphological operations to clean up
        kernel = np.ones((3, 3), np.uint8)
        morph = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel, iterations=2)
        morph = cv2.morphologyEx(morph, cv2.MORPH_OPEN, kernel, iterations=1)

        # Find contours
        contours, hierarchy = cv2.findContours(morph, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        objects = []
        for contour in contours:
            area = cv2.contourArea(contour)

            if 200 < area < 50000:
                # Approximate contour to polygon
                epsilon = 0.02 * cv2.arcLength(contour, True)
                approx = cv2.approxPolyDP(contour, epsilon, True)

                # Get bounding rectangle
                x, y, w, h = cv2.boundingRect(approx)

                # Calculate aspect ratio
                aspect_ratio = w / h if h > 0 else 0

                # Get oriented bounding box for better angle detection
                if len(contour) >= 5:
                    rect = cv2.minAreaRect(contour)
                    (cx, cy), (rect_w, rect_h), angle = rect

                    # Ensure width is the longer dimension
                    if rect_w < rect_h:
                        rect_w, rect_h = rect_h, rect_w
                        angle = angle + 90

                    # Calculate shape complexity (how many vertices in the approximation)
                    complexity = len(approx)

                    # Calculate solidity (contour area / convex hull area)
                    hull = cv2.convexHull(contour)
                    hull_area = cv2.contourArea(hull)
                    solidity = area / hull_area if hull_area > 0 else 0

                    objects.append({
                        "bbox": (x, y, x + w, y + h),
                        "center": (x + w // 2, y + h // 2),
                        "size": (w, h),
                        "area": area,
                        "aspect_ratio": aspect_ratio,
                        "angle": angle,
                        "complexity": complexity,
                        "solidity": solidity,
                        "method": "refined_contours",
                        "confidence": 0.7 * solidity  # Higher confidence for more solid shapes
                    })

        return objects

    def detect_objects_multiscale(self, image: np.ndarray, scales: List[float] = None) -> List[Dict[str, Any]]:
        """
        Detect objects at multiple scales using image pyramid
        Better for detecting objects of varying sizes
        """
        if scales is None:
            scales = [0.5, 0.75, 1.0, 1.25, 1.5]

        all_objects = []

        for scale in scales:
            # Resize image
            if scale == 1.0:
                scaled_image = image
            else:
                new_h = int(image.shape[0] * scale)
                new_w = int(image.shape[1] * scale)
                if new_h < 50 or new_w < 50:
                    continue
                scaled_image = cv2.resize(image, (new_w, new_h))

            # Detect using refined contours (fastest quality method)
            objects = self.detect_objects_refined_contours(scaled_image)

            # Scale bounding boxes back to original image size
            for obj in objects:
                if scale != 1.0:
                    x1, y1, x2, y2 = obj['bbox']
                    obj['bbox'] = (
                        int(x1 / scale),
                        int(y1 / scale),
                        int(x2 / scale),
                        int(y2 / scale)
                    )
                    cx, cy = obj['center']
                    obj['center'] = (int(cx / scale), int(cy / scale))
                    w, h = obj['size']
                    obj['size'] = (int(w / scale), int(h / scale))
                    obj['area'] = obj['area'] / (scale * scale)

                obj['detection_scale'] = scale
                obj['method'] = 'multiscale_refined'
                all_objects.append(obj)

        # Apply NMS to remove duplicates across scales
        return self._apply_nms(all_objects)

    def detect_objects_roi(self, image: np.ndarray, roi: Tuple[int, int, int, int],
                           methods: List[str] = None) -> List[Dict[str, Any]]:
        """
        Detect objects within a Region of Interest (ROI)
        Much faster when you know where to look

        Args:
            image: Full image
            roi: (x1, y1, x2, y2) defining the region of interest
            methods: List of method names to use (None = all methods)
        """
        x1, y1, x2, y2 = roi

        # Validate ROI
        x1 = max(0, min(x1, image.shape[1]))
        y1 = max(0, min(y1, image.shape[0]))
        x2 = max(0, min(x2, image.shape[1]))
        y2 = max(0, min(y2, image.shape[0]))

        if x2 <= x1 or y2 <= y1:
            return []

        # Extract ROI
        roi_image = image[y1:y2, x1:x2]

        # Detect objects in ROI
        if methods is None:
            methods = ['refined', 'adaptive', 'contour']

        objects = []

        for method in methods:
            if method == 'refined':
                objs = self.detect_objects_refined_contours(roi_image)
            elif method == 'adaptive':
                objs = self.detect_objects_adaptive_threshold(roi_image)
            elif method == 'contour':
                objs = self.detect_objects_contours(roi_image)
            elif method == 'hough':
                objs = self.detect_objects_hough_lines(roi_image)
            elif method == 'blob':
                objs = self.detect_objects_blob(roi_image)
            else:
                continue

            objects.extend(objs)

        # Translate bounding boxes to full image coordinates
        for obj in objects:
            bbox_x1, bbox_y1, bbox_x2, bbox_y2 = obj['bbox']
            obj['bbox'] = (bbox_x1 + x1, bbox_y1 + y1, bbox_x2 + x1, bbox_y2 + y1)

            center_x, center_y = obj['center']
            obj['center'] = (center_x + x1, center_y + y1)

            obj['roi'] = roi
            obj['method'] = f"roi_{obj['method']}"

        # Apply NMS
        return self._apply_nms(objects)

    def estimate_roi_from_previous(self, previous_objects: List[Dict[str, Any]],
                                    margin: int = 50) -> Optional[Tuple[int, int, int, int]]:
        """
        Estimate ROI based on previous detections
        Useful for tracking objects frame-to-frame
        """
        if not previous_objects:
            return None

        # Find bounding box of all previous objects
        all_x1 = [obj['bbox'][0] for obj in previous_objects]
        all_y1 = [obj['bbox'][1] for obj in previous_objects]
        all_x2 = [obj['bbox'][2] for obj in previous_objects]
        all_y2 = [obj['bbox'][3] for obj in previous_objects]

        # Add margin
        roi = (
            max(0, min(all_x1) - margin),
            max(0, min(all_y1) - margin),
            max(all_x2) + margin,
            max(all_y2) + margin
        )

        return roi

    def detect_all_objects(self, image: np.ndarray, template: Optional[np.ndarray] = None,
                           parallel: bool = True) -> List[Dict[str, Any]]:
        """
        Detect objects using all available methods including advanced techniques
        Now includes NMS to remove duplicate detections and optional parallel execution

        Args:
            image: Input image
            template: Optional template for template matching
            parallel: If True, run detection methods in parallel (default: True)
        """
        all_objects = []

        if parallel:
            # Run all detection methods in parallel for better performance
            with ThreadPoolExecutor(max_workers=6) as executor:
                # Submit all detection tasks
                futures = {
                    executor.submit(self.detect_objects_blob, image): "Blob",
                    executor.submit(self.detect_objects_contours, image): "Contour",
                    executor.submit(self.detect_objects_adaptive_threshold, image): "Adaptive",
                    executor.submit(self.detect_objects_color, image): "Color",
                    executor.submit(self.detect_objects_hough_lines, image): "Hough",
                    executor.submit(self.detect_objects_refined_contours, image): "Refined"
                }

                # Add template matching if template is provided
                if template is not None:
                    futures[executor.submit(self.detect_objects_template, image, template)] = "Template"

                # Collect results as they complete
                for future in as_completed(futures):
                    method_name = futures[future]
                    try:
                        objects = future.result()
                        all_objects.extend(objects)
                        print(f"{method_name} detection found {len(objects)} objects")
                    except Exception as e:
                        print(f"{method_name} detection failed: {e}")

        else:
            # Sequential execution (original behavior)
            # Blob detection (best for small objects like pens)
            blob_objects = self.detect_objects_blob(image)
            all_objects.extend(blob_objects)
            print(f"Blob detection found {len(blob_objects)} objects")

            # Contour detection
            contour_objects = self.detect_objects_contours(image)
            all_objects.extend(contour_objects)
            print(f"Contour detection found {len(contour_objects)} objects")

            # Adaptive threshold detection
            adaptive_objects = self.detect_objects_adaptive_threshold(image)
            all_objects.extend(adaptive_objects)
            print(f"Adaptive threshold found {len(adaptive_objects)} objects")

            # Color segmentation
            color_objects = self.detect_objects_color(image)
            all_objects.extend(color_objects)
            print(f"Color segmentation found {len(color_objects)} objects")

            # Hough line detection
            hough_objects = self.detect_objects_hough_lines(image)
            all_objects.extend(hough_objects)
            print(f"Hough line detection found {len(hough_objects)} objects")

            # Refined contour detection
            refined_objects = self.detect_objects_refined_contours(image)
            all_objects.extend(refined_objects)
            print(f"Refined contour detection found {len(refined_objects)} objects")

            # Template matching (if template provided)
            if template is not None:
                template_objects = self.detect_objects_template(image, template)
                all_objects.extend(template_objects)
                print(f"Template matching found {len(template_objects)} objects")

        print(f"Total objects before NMS: {len(all_objects)}")

        # Apply NMS to remove duplicate detections
        nms_objects = self._apply_nms(all_objects)
        print(f"After NMS: {len(nms_objects)} objects")

        # Filter and rank objects to find the best pen candidate
        filtered_objects = self._filter_pen_objects(nms_objects)
        print(f"After filtering for pen characteristics: {len(filtered_objects)} objects")

        return filtered_objects
    
    def _filter_pen_objects(self, objects: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Filter objects to find the best pen candidate based on characteristics
        """
        if not objects:
            return []
        
        # Score each object based on pen-like characteristics
        scored_objects = []
        for obj in objects:
            score = 0
            
            # Size scoring (pens are typically medium-sized)
            area = obj.get('area', 0)
            if 500 < area < 5000:  # Good size range for pens
                score += 3
            elif 100 < area < 10000:  # Acceptable size range
                score += 1
            
            # Aspect ratio scoring (pens are typically elongated)
            aspect_ratio = obj.get('aspect_ratio', 1)
            if 2 < aspect_ratio < 8:  # Good pen aspect ratio
                score += 3
            elif 1.5 < aspect_ratio < 12:  # Acceptable aspect ratio
                score += 1
            
            # Method scoring (some methods are more reliable)
            method = obj.get('method', '')
            if method == 'blob_detection':
                score += 2
            elif method == 'template_matching':
                score += 3
            elif method == 'adaptive_threshold':
                score += 1
            
            # Confidence scoring (if available)
            confidence = obj.get('confidence', 0)
            if confidence > 0.8:
                score += 2
            elif confidence > 0.6:
                score += 1
            
            # Size consistency (width and height should be reasonable)
            size = obj.get('size', (0, 0))
            w, h = size
            if 10 < w < 200 and 10 < h < 200:  # Reasonable dimensions
                score += 1
            
            scored_objects.append((obj, score))
        
        # Sort by score (highest first)
        scored_objects.sort(key=lambda x: x[1], reverse=True)
        
        # Return only the top candidates (max 3)
        top_objects = [obj for obj, score in scored_objects[:3] if score > 0]
        
        return top_objects
    
    def detect_pen_only(self, image: np.ndarray) -> List[Dict[str, Any]]:
        """
        Detect only the pen using the most effective method for pen detection
        """
        # Use adaptive threshold as it's most effective for pen detection
        objects = self.detect_objects_adaptive_threshold(image)
        
        # Filter for pen characteristics more strictly
        pen_objects = []
        for obj in objects:
            area = obj.get('area', 0)
            aspect_ratio = obj.get('aspect_ratio', 1)
            size = obj.get('size', (0, 0))
            w, h = size
            
            # Strict pen criteria
            if (1000 < area < 8000 and  # Pen-sized area
                2 < aspect_ratio < 6 and  # Elongated shape
                20 < w < 150 and 20 < h < 100):  # Reasonable dimensions
                pen_objects.append(obj)
        
        # If no objects meet strict criteria, relax slightly
        if not pen_objects:
            for obj in objects:
                area = obj.get('area', 0)
                aspect_ratio = obj.get('aspect_ratio', 1)
                size = obj.get('size', (0, 0))
                w, h = size
                
                # Relaxed pen criteria
                if (500 < area < 15000 and  # Larger area range
                    1.5 < aspect_ratio < 8 and  # More flexible aspect ratio
                    15 < w < 200 and 15 < h < 150):  # More flexible dimensions
                    pen_objects.append(obj)
        
        # Return only the best candidate
        if pen_objects:
            # Sort by area (largest first) and return the best one
            pen_objects.sort(key=lambda x: x.get('area', 0), reverse=True)
            return [pen_objects[0]]  # Return only the best candidate
        
        return []
    
    def draw_bounding_boxes(self, image: np.ndarray, objects: List[Dict[str, Any]], 
                          show_info: bool = True) -> np.ndarray:
        """
        Draw bounding boxes on image
        """
        result_image = image.copy()
        
        for i, obj in enumerate(objects):
            bbox = obj["bbox"]
            x1, y1, x2, y2 = bbox
            
            # Draw bounding box
            color = (0, 255, 0) if obj.get("confidence", 1) > 0.7 else (0, 255, 255)
            cv2.rectangle(result_image, (x1, y1), (x2, y2), color, 2)
            
            if show_info:
                # Draw object info
                info_text = f"Obj {i+1}"
                if "confidence" in obj:
                    info_text += f" ({obj['confidence']:.2f})"
                if "color" in obj:
                    info_text += f" {obj['color']}"
                
                cv2.putText(result_image, info_text, (x1, y1 - 10),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
                
                # Draw center point
                center = obj["center"]
                cv2.circle(result_image, center, 3, (255, 0, 0), -1)
        
        return result_image

def test_simple_bounding_box():
    """Test the simple bounding box detector"""
    print("=== Simple Bounding Box Detection Test ===")
    
    try:
        # Load test image
        image = cv2.imread("template-1.png")
        if image is None:
            print("❌ Could not load template-1.png")
            return
        
        print(f"✅ Loaded image: {image.shape}")
        
        # Initialize detector
        detector = SimpleBoundingBoxDetector()
        
        # Detect objects using different methods
        print("\n1. Contour Detection...")
        contour_objects = detector.detect_objects_contours(image)
        print(f"   Found {len(contour_objects)} objects")
        
        print("\n2. Color Segmentation...")
        color_objects = detector.detect_objects_color(image)
        print(f"   Found {len(color_objects)} objects")
        
        print("\n3. All Methods Combined...")
        all_objects = detector.detect_all_objects(image)
        print(f"   Found {len(all_objects)} total objects")
        
        print("\n4. Pen-Only Detection...")
        pen_objects = detector.detect_pen_only(image)
        print(f"   Found {len(pen_objects)} pen objects")
        
        # Draw results for all objects
        print("\n5. Drawing bounding boxes for all objects...")
        result_image_all = detector.draw_bounding_boxes(image, all_objects)
        
        # Draw results for pen only
        print("6. Drawing bounding boxes for pen only...")
        result_image_pen = detector.draw_bounding_boxes(image, pen_objects)
        
        # Save results
        output_path_all = "template-1_all_objects.png"
        output_path_pen = "template-1_pen_only.png"
        cv2.imwrite(output_path_all, result_image_all)
        cv2.imwrite(output_path_pen, result_image_pen)
        print(f"✅ All objects result saved as: {output_path_all}")
        print(f"✅ Pen only result saved as: {output_path_pen}")
        
        # Display images (if possible)
        try:
            cv2.imshow("All Objects Detection", result_image_all)
            cv2.imshow("Pen Only Detection", result_image_pen)
            print("\nPress any key to close the image windows...")
            cv2.waitKey(0)
            cv2.destroyAllWindows()
        except:
            print("Note: Could not display images (no display available)")
        
        # Print object details
        print("\n7. All Objects Details:")
        for i, obj in enumerate(all_objects):
            print(f"   Object {i+1}:")
            print(f"     Bbox: {obj['bbox']}")
            print(f"     Center: {obj['center']}")
            print(f"     Size: {obj['size']}")
            print(f"     Method: {obj['method']}")
            if "confidence" in obj:
                print(f"     Confidence: {obj['confidence']:.3f}")
            if "color" in obj:
                print(f"     Color: {obj['color']}")
        
        print("\n8. Pen Objects Details:")
        for i, obj in enumerate(pen_objects):
            print(f"   Pen {i+1}:")
            print(f"     Bbox: {obj['bbox']}")
            print(f"     Center: {obj['center']}")
            print(f"     Size: {obj['size']}")
            print(f"     Area: {obj['area']}")
            print(f"     Aspect Ratio: {obj['aspect_ratio']:.2f}")
            print(f"     Method: {obj['method']}")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_simple_bounding_box()
