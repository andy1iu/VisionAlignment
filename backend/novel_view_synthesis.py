#!/usr/bin/env python3
"""
Novel View Synthesis for Automotive Alignment Visualization
Generates multiple viewpoints to visualize alignment quality
"""

import numpy as np
import cv2
import math
from typing import List, Tuple, Optional, Dict
import logging
from dataclasses import dataclass

logger = logging.getLogger(__name__)

@dataclass
class Viewpoint:
    """Represents a camera viewpoint"""
    azimuth: float  # Horizontal angle in degrees
    elevation: float  # Vertical angle in degrees
    distance: float  # Distance from object
    name: str  # Human-readable name

@dataclass
class SynthesisResult:
    """Result of novel view synthesis"""
    viewpoint: Viewpoint
    synthesized_image: np.ndarray
    confidence: float
    alignment_quality: float

class NovelViewSynthesizer:
    """Generates novel viewpoints for alignment visualization"""
    
    def __init__(self):
        self.camera_intrinsics = None
        self.template_3d_points = None
        self.setup_default_camera()
    
    def setup_default_camera(self):
        """Setup default camera parameters for automotive alignment"""
        # Typical automotive camera parameters
        self.camera_intrinsics = {
            'fx': 1000.0,  # Focal length X
            'fy': 1000.0,  # Focal length Y
            'cx': 320.0,   # Principal point X
            'cy': 240.0,   # Principal point Y
            'width': 640,
            'height': 480
        }
    
    def create_3d_template_points(self, template: np.ndarray) -> np.ndarray:
        """Create 3D points from 2D template for novel view generation"""
        h, w = template.shape[:2]
        
        # Create 3D points based on template features
        points_3d = []
        
        # Corner points (assuming rectangular automotive part)
        corner_points = [
            [-w/2, -h/2, 0],  # Top-left
            [w/2, -h/2, 0],   # Top-right
            [w/2, h/2, 0],    # Bottom-right
            [-w/2, h/2, 0]    # Bottom-left
        ]
        
        # Center points
        center_points = [
            [0, 0, 0],        # Center
            [-w/4, -h/4, 0],  # Top-left quadrant
            [w/4, -h/4, 0],   # Top-right quadrant
            [-w/4, h/4, 0],   # Bottom-left quadrant
            [w/4, h/4, 0]     # Bottom-right quadrant
        ]
        
        # Edge midpoints
        edge_points = [
            [0, -h/2, 0],     # Top edge
            [w/2, 0, 0],      # Right edge
            [0, h/2, 0],      # Bottom edge
            [-w/2, 0, 0]      # Left edge
        ]
        
        points_3d = np.array(corner_points + center_points + edge_points, dtype=np.float32)
        
        # Add some depth variation to make it more realistic
        points_3d[:, 2] += np.random.normal(0, 2, len(points_3d))
        
        self.template_3d_points = points_3d
        return points_3d
    
    def generate_viewpoint_matrix(self, viewpoint: Viewpoint) -> np.ndarray:
        """Generate camera transformation matrix for given viewpoint"""
        # Convert angles to radians
        azimuth_rad = math.radians(viewpoint.azimuth)
        elevation_rad = math.radians(viewpoint.elevation)
        
        # Calculate camera position
        x = viewpoint.distance * math.cos(elevation_rad) * math.cos(azimuth_rad)
        y = viewpoint.distance * math.cos(elevation_rad) * math.sin(azimuth_rad)
        z = viewpoint.distance * math.sin(elevation_rad)
        
        camera_pos = np.array([x, y, z])
        
        # Look at origin
        target = np.array([0, 0, 0])
        up = np.array([0, 0, 1])
        
        # Create view matrix
        forward = target - camera_pos
        forward = forward / np.linalg.norm(forward)
        
        right = np.cross(forward, up)
        right = right / np.linalg.norm(right)
        
        up = np.cross(right, forward)
        up = up / np.linalg.norm(up)
        
        # Rotation matrix
        R = np.column_stack([right, up, -forward])
        
        # Translation
        t = -R @ camera_pos
        
        # 4x4 transformation matrix
        view_matrix = np.eye(4)
        view_matrix[:3, :3] = R
        view_matrix[:3, 3] = t
        
        return view_matrix
    
    def project_3d_to_2d(self, points_3d: np.ndarray, view_matrix: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
        """Project 3D points to 2D using camera parameters"""
        # Transform points to camera space
        points_3d_homogeneous = np.column_stack([points_3d, np.ones(len(points_3d))])
        points_camera = (view_matrix @ points_3d_homogeneous.T).T
        
        # Project to image plane
        fx, fy = self.camera_intrinsics['fx'], self.camera_intrinsics['fy']
        cx, cy = self.camera_intrinsics['cx'], self.camera_intrinsics['cy']
        
        # Avoid division by zero
        z_coords = points_camera[:, 2]
        z_coords[z_coords <= 0] = 0.001
        
        u = fx * points_camera[:, 0] / z_coords + cx
        v = fy * points_camera[:, 1] / z_coords + cy
        
        # Filter points that are in front of camera and within image bounds
        valid_mask = (z_coords > 0) & (u >= 0) & (u < self.camera_intrinsics['width']) & (v >= 0) & (v < self.camera_intrinsics['height'])
        
        # If no valid points, create some default points in the center
        if not np.any(valid_mask):
            # Create a default rectangle in the center
            w, h = self.camera_intrinsics['width'], self.camera_intrinsics['height']
            center_x, center_y = w // 2, h // 2
            size = min(w, h) // 4
            
            default_points = np.array([
                [center_x - size, center_y - size],  # Top-left
                [center_x + size, center_y - size],  # Top-right
                [center_x + size, center_y + size],  # Bottom-right
                [center_x - size, center_y + size],  # Bottom-left
                [center_x, center_y],                # Center
                [center_x - size//2, center_y - size//2],  # Top-left quadrant
                [center_x + size//2, center_y - size//2],  # Top-right quadrant
                [center_x - size//2, center_y + size//2],  # Bottom-left quadrant
                [center_x + size//2, center_y + size//2],  # Bottom-right quadrant
                [center_x, center_y - size],         # Top edge
                [center_x + size, center_y],         # Right edge
                [center_x, center_y + size],         # Bottom edge
                [center_x - size, center_y]          # Left edge
            ])
            
            return default_points, np.ones(len(default_points), dtype=bool)
        
        points_2d = np.column_stack([u, v])
        
        return points_2d, valid_mask
    
    def synthesize_view(self, template: np.ndarray, viewpoint: Viewpoint, 
                       alignment_result: Optional[Dict] = None) -> SynthesisResult:
        """Synthesize a novel view of the template"""
        try:
            # Create 3D points if not already done
            if self.template_3d_points is None:
                self.create_3d_template_points(template)
            
            # Generate viewpoint transformation
            view_matrix = self.generate_viewpoint_matrix(viewpoint)
            
            # Project 3D points to 2D
            points_2d, valid_mask = self.project_3d_to_2d(self.template_3d_points, view_matrix)
            
            # Create output image
            output_image = np.zeros((self.camera_intrinsics['height'], 
                                   self.camera_intrinsics['width'], 3), dtype=np.uint8)
            
            # Apply alignment transformations if provided
            if alignment_result:
                # Apply rotation, scale, and translation from alignment result
                rotation = alignment_result.get('rotation_offset', 0)
                scale = alignment_result.get('scale_factor', 1.0)
                translation = alignment_result.get('position_offset', (0, 0))
                
                # Transform template
                h, w = template.shape[:2]
                center = (w // 2, h // 2)
                
                # Apply transformations
                M = cv2.getRotationMatrix2D(center, rotation, scale)
                M[0, 2] += translation[0]
                M[1, 2] += translation[1]
                
                transformed_template = cv2.warpAffine(template, M, (w, h))
            else:
                transformed_template = template
            
            # Render the template in the novel view
            self._render_template_in_view(output_image, transformed_template, points_2d, valid_mask, viewpoint)
            
            # Calculate confidence based on viewpoint and alignment
            confidence = self._calculate_view_confidence(viewpoint, alignment_result)
            
            # Calculate alignment quality visualization
            alignment_quality = self._calculate_alignment_quality(alignment_result)
            
            return SynthesisResult(
                viewpoint=viewpoint,
                synthesized_image=output_image,
                confidence=confidence,
                alignment_quality=alignment_quality
            )
            
        except Exception as e:
            logger.error(f"Error synthesizing view: {e}")
            # Return empty result
            return SynthesisResult(
                viewpoint=viewpoint,
                synthesized_image=np.zeros((480, 640, 3), dtype=np.uint8),
                confidence=0.0,
                alignment_quality=0.0
            )
    
    def _render_template_in_view(self, output_image: np.ndarray, template: np.ndarray, 
                                points_2d: np.ndarray, valid_mask: np.ndarray, viewpoint: Viewpoint):
        """Render the template in the novel view"""
        h, w = output_image.shape[:2]
        
        # Get valid 2D points
        valid_points = points_2d[valid_mask]
        
        if len(valid_points) == 0:
            # Fallback: render a simple representation in the center
            center_x, center_y = w // 2, h // 2
            cv2.rectangle(output_image, (center_x - 50, center_y - 50), 
                         (center_x + 50, center_y + 50), (0, 255, 0), 2)
            cv2.circle(output_image, (center_x, center_y), 20, (0, 255, 255), 2)
            self._add_viewpoint_info(output_image, viewpoint)
            return
        
        # Render the actual transformed template instead of just wireframe
        self._render_transformed_template(output_image, template, valid_points, viewpoint)
        
        # Add viewpoint information
        self._add_viewpoint_info(output_image, viewpoint)
    
    def _render_transformed_template(self, output_image: np.ndarray, template: np.ndarray, 
                                   valid_points: np.ndarray, viewpoint: Viewpoint):
        """Render the actual transformed automotive template"""
        h, w = output_image.shape[:2]
        
        if len(valid_points) < 4:
            return
        
        # Get corner points
        corners = valid_points[:4]
        corners = np.clip(corners, 0, [w-1, h-1])
        
        # Calculate the bounding box of the transformed template
        min_x, min_y = np.min(corners, axis=0).astype(int)
        max_x, max_y = np.max(corners, axis=0).astype(int)
        
        # Ensure bounds
        min_x = max(0, min_x)
        min_y = max(0, min_y)
        max_x = min(w, max_x)
        max_y = min(h, max_y)
        
        if max_x <= min_x or max_y <= min_y:
            return
        
        # Calculate the size of the template in the view
        template_w = max_x - min_x
        template_h = max_y - min_y
        
        if template_w < 10 or template_h < 10:
            return
        
        # Resize the original template to fit the transformed size
        resized_template = cv2.resize(template, (template_w, template_h))
        
        # Create a mask for the transformed area
        mask = np.zeros((h, w), dtype=np.uint8)
        
        # Create a polygon from the corner points
        if len(corners) >= 4:
            # Create a more complex polygon that represents the transformed rectangle
            # For now, we'll use a simple rectangle approximation
            cv2.rectangle(mask, (min_x, min_y), (max_x, max_y), 255, -1)
        
        # Place the resized template in the output image
        roi = output_image[min_y:max_y, min_x:max_x]
        if roi.shape[:2] == resized_template.shape[:2]:
            # Blend the template with the background
            alpha = 0.8  # Transparency factor
            output_image[min_y:max_y, min_x:max_x] = cv2.addWeighted(
                roi, 1-alpha, resized_template, alpha, 0
            )
        
        # Draw the outline of the transformed template
        if len(corners) >= 4:
            # Draw the transformed rectangle outline
            for i in range(4):
                pt1 = tuple(map(int, corners[i]))
                pt2 = tuple(map(int, corners[(i + 1) % 4]))
                cv2.line(output_image, pt1, pt2, (0, 255, 0), 3)
        
        # Draw center crosshair if we have center point
        if len(valid_points) > 4:
            center = valid_points[4]  # Center point
            center_int = tuple(map(int, np.clip(center, 0, [w-1, h-1])))
            
            # Draw crosshair
            cv2.line(output_image, 
                    (center_int[0] - 20, center_int[1]), 
                    (center_int[0] + 20, center_int[1]), 
                    (255, 255, 255), 3)
            cv2.line(output_image, 
                    (center_int[0], center_int[1] - 20), 
                    (center_int[0], center_int[1] + 20), 
                    (255, 255, 255), 3)
            
            # Draw center circle
            cv2.circle(output_image, center_int, 15, (0, 255, 255), 3)
        
        # Draw corner markers
        if len(valid_points) >= 4:
            for i, corner in enumerate(corners):
                pt = tuple(map(int, corner))
                cv2.circle(output_image, pt, 8, (255, 0, 0), -1)
                cv2.putText(output_image, str(i+1), (pt[0]-5, pt[1]+5), 
                           cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)
    
    def _add_viewpoint_info(self, image: np.ndarray, viewpoint: Viewpoint):
        """Add viewpoint information overlay to the image"""
        h, w = image.shape[:2]
        
        # Add text overlay
        info_text = f"View: {viewpoint.name}"
        angle_text = f"Az: {viewpoint.azimuth:.1f}° El: {viewpoint.elevation:.1f}°"
        dist_text = f"Dist: {viewpoint.distance:.1f}"
        
        cv2.putText(image, info_text, (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        cv2.putText(image, angle_text, (10, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 200), 1)
        cv2.putText(image, dist_text, (10, 80), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 200), 1)
    
    def _calculate_view_confidence(self, viewpoint: Viewpoint, alignment_result: Optional[Dict]) -> float:
        """Calculate confidence for the synthesized view"""
        base_confidence = 0.8
        
        # Adjust based on viewpoint angle
        if abs(viewpoint.elevation) > 45:
            base_confidence *= 0.7  # Lower confidence for extreme angles
        
        if abs(viewpoint.azimuth) > 90:
            base_confidence *= 0.8  # Lower confidence for side views
        
        # Adjust based on alignment quality
        if alignment_result:
            alignment_quality = alignment_result.get('percent_match', 0) / 100.0
            base_confidence *= alignment_quality
        
        return min(1.0, base_confidence)
    
    def _calculate_alignment_quality(self, alignment_result: Optional[Dict]) -> float:
        """Calculate alignment quality score"""
        if not alignment_result:
            return 0.0
        
        return alignment_result.get('percent_match', 0) / 100.0
    
    def generate_automotive_viewpoints(self) -> List[Viewpoint]:
        """Generate standard automotive inspection viewpoints"""
        viewpoints = [
            # Front views
            Viewpoint(0, 0, 200, "Front View"),
            Viewpoint(0, 15, 200, "Front Elevated"),
            Viewpoint(0, -15, 200, "Front Depressed"),
            
            # Side views
            Viewpoint(90, 0, 200, "Right Side"),
            Viewpoint(-90, 0, 200, "Left Side"),
            Viewpoint(90, 15, 200, "Right Side Elevated"),
            Viewpoint(-90, 15, 200, "Left Side Elevated"),
            
            # Diagonal views
            Viewpoint(45, 0, 200, "Right Diagonal"),
            Viewpoint(-45, 0, 200, "Left Diagonal"),
            Viewpoint(45, 15, 200, "Right Diagonal Elevated"),
            Viewpoint(-45, 15, 200, "Left Diagonal Elevated"),
            
            # Top views
            Viewpoint(0, 60, 200, "Top View"),
            Viewpoint(0, 75, 200, "Top Angled"),
            
            # Close inspection views
            Viewpoint(0, 0, 150, "Close Front"),
            Viewpoint(90, 0, 150, "Close Right"),
            Viewpoint(-90, 0, 150, "Close Left"),
        ]
        
        return viewpoints
    
    def create_alignment_visualization(self, template: np.ndarray, 
                                     alignment_result: Dict) -> List[SynthesisResult]:
        """Create comprehensive alignment visualization from multiple viewpoints"""
        viewpoints = self.generate_automotive_viewpoints()
        results = []
        
        for viewpoint in viewpoints:
            result = self.synthesize_view(template, viewpoint, alignment_result)
            results.append(result)
        
        return results
    
    def create_comparison_visualization(self, template: np.ndarray, 
                                      perfect_alignment: Dict,
                                      current_alignment: Dict) -> List[SynthesisResult]:
        """Create side-by-side comparison of perfect vs current alignment"""
        viewpoints = [
            Viewpoint(0, 0, 200, "Front Comparison"),
            Viewpoint(90, 0, 200, "Side Comparison"),
            Viewpoint(45, 15, 200, "Diagonal Comparison"),
        ]
        
        results = []
        for viewpoint in viewpoints:
            # Perfect alignment view
            perfect_result = self.synthesize_view(template, viewpoint, perfect_alignment)
            perfect_result.viewpoint.name = f"Perfect_{viewpoint.name}"
            results.append(perfect_result)
            
            # Current alignment view
            current_result = self.synthesize_view(template, viewpoint, current_alignment)
            current_result.viewpoint.name = f"Current_{viewpoint.name}"
            results.append(current_result)
        
        return results
    
    def create_before_after_visualization(self, template: np.ndarray, 
                                        before_alignment: Dict,
                                        after_alignment: Dict) -> List[SynthesisResult]:
        """Create before/after alignment visualization for multiple viewpoints"""
        viewpoints = [
            Viewpoint(0, 0, 200, "Front View"),
            Viewpoint(45, 0, 200, "Right Diagonal"),
            Viewpoint(90, 0, 200, "Right Side"),
            Viewpoint(0, 30, 200, "Front Elevated"),
            Viewpoint(0, 60, 200, "Top View"),
            Viewpoint(-45, 0, 200, "Left Diagonal"),
        ]
        
        results = []
        for viewpoint in viewpoints:
            # Before alignment view
            before_result = self.synthesize_view(template, viewpoint, before_alignment)
            before_result.viewpoint.name = f"BEFORE_{viewpoint.name}"
            results.append(before_result)
            
            # After alignment view
            after_result = self.synthesize_view(template, viewpoint, after_alignment)
            after_result.viewpoint.name = f"AFTER_{viewpoint.name}"
            results.append(after_result)
        
        return results
    
    def create_side_by_side_comparison(self, template: np.ndarray, 
                                     before_alignment: Dict,
                                     after_alignment: Dict) -> List[np.ndarray]:
        """Create side-by-side before/after comparison images"""
        viewpoints = [
            Viewpoint(0, 0, 200, "Front"),
            Viewpoint(90, 0, 200, "Side"),
            Viewpoint(45, 15, 200, "Diagonal"),
        ]
        
        comparison_images = []
        
        for viewpoint in viewpoints:
            # Generate before and after views
            before_result = self.synthesize_view(template, viewpoint, before_alignment)
            after_result = self.synthesize_view(template, viewpoint, after_alignment)
            
            # Create side-by-side image
            before_img = before_result.synthesized_image
            after_img = after_result.synthesized_image
            
            # Ensure both images are the same size
            h, w = before_img.shape[:2]
            after_img = cv2.resize(after_img, (w, h))
            
            # Create side-by-side comparison
            side_by_side = np.hstack([before_img, after_img])
            
            # Add divider line
            cv2.line(side_by_side, (w, 0), (w, h), (255, 255, 255), 2)
            
            # Add labels
            cv2.putText(side_by_side, "BEFORE", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 255), 2)
            cv2.putText(side_by_side, "AFTER", (w + 10, 30), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 255, 0), 2)
            
            # Add viewpoint info
            cv2.putText(side_by_side, f"View: {viewpoint.name}", (10, h - 20), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            
            # Add alignment quality info
            before_quality = before_result.alignment_quality
            after_quality = after_result.alignment_quality
            improvement = after_quality - before_quality
            
            cv2.putText(side_by_side, f"Quality: {before_quality:.1f}", (10, h - 50), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 255), 2)
            cv2.putText(side_by_side, f"Quality: {after_quality:.1f}", (w + 10, h - 50), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)
            cv2.putText(side_by_side, f"Improvement: {improvement:+.1f}", (w//2 - 50, h - 20), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 0), 2)
            
            comparison_images.append(side_by_side)
        
        return comparison_images

# Example usage and testing
if __name__ == "__main__":
    # Create a sample automotive template
    template = np.zeros((300, 300, 3), dtype=np.uint8)
    cv2.rectangle(template, (50, 50), (250, 250), (0, 255, 0), -1)
    cv2.rectangle(template, (50, 50), (250, 250), (255, 255, 255), 3)
    cv2.circle(template, (150, 150), 20, (0, 255, 255), 3)
    
    # Create synthesizer
    synthesizer = NovelViewSynthesizer()
    
    # Generate viewpoints
    viewpoints = synthesizer.generate_automotive_viewpoints()
    
    # Test synthesis
    for i, viewpoint in enumerate(viewpoints[:5]):  # Test first 5 viewpoints
        result = synthesizer.synthesize_view(template, viewpoint)
        cv2.imwrite(f"novel_view_{i}_{viewpoint.name.replace(' ', '_')}.png", result.synthesized_image)
        print(f"Generated view: {viewpoint.name} (confidence: {result.confidence:.2f})")
