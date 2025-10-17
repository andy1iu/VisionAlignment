#!/usr/bin/env python3
"""
Example usage of the Region Calibration alignment method
"""

import cv2
import numpy as np
from alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

def example_region_calibration():
    """
    Example demonstrating the region calibration workflow:
    1. Load master image
    2. Select 4 calibration points (corners)
    3. Add calibration template
    4. Test alignment with current image
    """
    
    # Initialize detector
    detector = AdvancedAlignmentDetector()
    
    # Example 1: Load master image and define calibration points
    # In a real application, these points would be selected by the user via UI
    master_image = cv2.imread("path/to/master_image.jpg")
    
    if master_image is None:
        print("Please provide a valid master image path")
        return
    
    # Example calibration points (4 corners of the region to track)
    # Order: top-left, top-right, bottom-right, bottom-left
    # These would typically come from user clicks in a web interface
    calibration_points = np.array([
        [100, 100],   # Top-left corner
        [500, 100],   # Top-right corner
        [500, 400],   # Bottom-right corner
        [100, 400]    # Bottom-left corner
    ], dtype=np.float32)
    
    # Add calibration template
    success = detector.add_calibration_template(
        template_id="master_region",
        image=master_image,
        calibration_points=calibration_points,
        metadata={"description": "Master calibration region"}
    )
    
    if not success:
        print("Failed to add calibration template")
        return
    
    print("✓ Calibration template added successfully")
    print(f"  - Template ID: master_region")
    print(f"  - Calibration points: {calibration_points.tolist()}")
    
    # Example 2: Test alignment with a current image
    current_image = cv2.imread("path/to/current_image.jpg")
    
    if current_image is None:
        print("Please provide a valid current image path")
        return
    
    # Perform alignment detection
    result = detector.detect_alignment(
        image=current_image,
        template_id="master_region",
        method=AlignmentMethod.REGION_CALIBRATION
    )
    
    if result is None:
        print("✗ Alignment detection failed")
        return
    
    print("\n✓ Alignment detection completed")
    print(f"  - Success: {result.success}")
    print(f"  - Percent Match: {result.percent_match:.2f}%")
    print(f"  - Confidence: {result.confidence:.2f}")
    print(f"  - Position Offset: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f}) pixels")
    print(f"  - Rotation Offset: {result.rotation_offset:.2f}°")
    print(f"  - Scale Factor: {result.scale_factor:.3f}")
    
    # Display lighting offset information
    if result.lighting_offset:
        print("\n  Lighting Quality Metrics:")
        print(f"    - Region Status: {result.lighting_offset.get('region_status', 'UNKNOWN')}")
        print(f"    - Quality Score: {result.lighting_offset.get('quality_score', 0.0):.2f}")
        print(f"\n    Master vs Current Comparison:")
        print(f"    - Brightness: {result.lighting_offset.get('brightness_master', 0):.1f} → "
              f"{result.lighting_offset.get('brightness_current', 0):.1f} "
              f"({result.lighting_offset.get('brightness', 0):+.1f}%)")
        print(f"    - Contrast: {result.lighting_offset.get('contrast_master', 0):.1f} → "
              f"{result.lighting_offset.get('contrast_current', 0):.1f} "
              f"({result.lighting_offset.get('contrast', 0):+.1f}%)")
        print(f"    - Clipping: {result.lighting_offset.get('clipping_master', 0):.4f} → "
              f"{result.lighting_offset.get('clipping_current', 0):.4f} "
              f"({result.lighting_offset.get('clipping', 0):+.1f}%)")
        print(f"    - Saturation: {result.lighting_offset.get('saturation_master', 0):.2f} → "
              f"{result.lighting_offset.get('saturation_current', 0):.2f} "
              f"({result.lighting_offset.get('saturation', 0):+.1f}%)")
    
    # Display movement instructions
    print("\n  Movement Instructions:")
    print(f"    - Move Right: {result.instructions.get('moveRight', 0):.2f} mm")
    print(f"    - Move Up: {result.instructions.get('moveUp', 0):.2f} mm")
    print(f"    - Rotate CCW: {result.instructions.get('rotateCCW', 0):.2f}°")
    print(f"    - Move Closer: {result.instructions.get('moveCloser', 0):.2f} mm")
    
    # Determine directional guidance
    if result.lighting_offset and result.lighting_offset.get('region_status') == 'OUTSIDE':
        print("\n  ⚠ REGION OUTSIDE - Object needs realignment")
        print("    Suggested Actions:")
        
        # Determine primary movement direction
        move_x = result.instructions.get('moveRight', 0)
        move_y = result.instructions.get('moveUp', 0)
        
        if abs(move_x) > abs(move_y):
            if move_x > 0:
                print("    → Move object RIGHT")
            else:
                print("    ← Move object LEFT")
        else:
            if move_y > 0:
                print("    ↓ Move object DOWN")
            else:
                print("    ↑ Move object UP")
    else:
        print("\n  ✓ REGION INSIDE - Object is within calibrated bounds")


def example_with_simulated_data():
    """
    Example with simulated data for testing without actual images
    """
    print("\n" + "="*60)
    print("Simulated Region Calibration Example")
    print("="*60)
    
    detector = AdvancedAlignmentDetector()
    
    # Create a synthetic master image (white rectangle on gray background)
    master_image = np.ones((600, 800, 3), dtype=np.uint8) * 128
    cv2.rectangle(master_image, (200, 150), (600, 450), (255, 255, 255), -1)
    
    # Add some texture for feature matching
    for i in range(50):
        pt1 = (np.random.randint(200, 600), np.random.randint(150, 450))
        pt2 = (np.random.randint(200, 600), np.random.randint(150, 450))
        cv2.line(master_image, pt1, pt2, (0, 0, 0), 1)
    
    # Define calibration points around the rectangle
    calibration_points = np.array([
        [200, 150],   # Top-left
        [600, 150],   # Top-right
        [600, 450],   # Bottom-right
        [200, 450]    # Bottom-left
    ], dtype=np.float32)
    
    # Add calibration template
    success = detector.add_calibration_template(
        template_id="synthetic_master",
        image=master_image,
        calibration_points=calibration_points,
        metadata={"type": "synthetic", "description": "Synthetic test data"}
    )
    
    print(f"\n✓ Calibration template created: {success}")
    
    # Simulate current image with slight translation and rotation
    current_image = np.ones((600, 800, 3), dtype=np.uint8) * 128
    
    # Apply transformation: translate by (50, 30) and rotate by 5 degrees
    center = (400, 300)
    angle = 5
    scale = 1.0
    
    M = cv2.getRotationMatrix2D(center, angle, scale)
    M[0, 2] += 50  # translate x
    M[1, 2] += 30  # translate y
    
    # Create the same rectangle but transformed
    temp_img = np.ones((600, 800, 3), dtype=np.uint8) * 128
    cv2.rectangle(temp_img, (200, 150), (600, 450), (255, 255, 255), -1)
    for i in range(50):
        pt1 = (np.random.randint(200, 600), np.random.randint(150, 450))
        pt2 = (np.random.randint(200, 600), np.random.randint(150, 450))
        cv2.line(temp_img, pt1, pt2, (0, 0, 0), 1)
    
    current_image = cv2.warpAffine(temp_img, M, (800, 600))
    
    # Perform alignment detection
    result = detector.detect_alignment(
        image=current_image,
        template_id="synthetic_master",
        method=AlignmentMethod.REGION_CALIBRATION
    )
    
    if result:
        print("\n✓ Alignment Result:")
        print(f"  Position Offset: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f}) px")
        print(f"  Expected: (~50, ~30) px")
        print(f"  Rotation: {result.rotation_offset:.2f}° (Expected: ~5°)")
        print(f"  Scale: {result.scale_factor:.3f} (Expected: ~1.0)")
        
        if result.lighting_offset:
            print(f"  Region Status: {result.lighting_offset.get('region_status', 'UNKNOWN')}")
    else:
        print("\n✗ Alignment detection failed")


if __name__ == "__main__":
    print("Region Calibration Algorithm Example")
    print("=" * 60)
    print("\nThis example demonstrates the 4-point region calibration")
    print("alignment method with image quality metrics.")
    print("\nFeatures:")
    print("  • 4-point calibration setup")
    print("  • Position, rotation, and scale detection")
    print("  • Lighting quality metrics (brightness, contrast, saturation, clipping)")
    print("  • Inside/Outside region detection")
    print("  • Directional movement guidance")
    print("\n" + "=" * 60)
    
    # Run simulated example
    example_with_simulated_data()
    
    print("\n\nTo use with real images, uncomment and modify the")
    print("example_region_calibration() function with your image paths.")

