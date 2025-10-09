#!/usr/bin/env python3
"""
Test script to demonstrate debug logging functionality in alignment algorithm
"""

import cv2
import numpy as np
import logging
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

# Configure logging to see debug messages
logging.basicConfig(level=logging.DEBUG, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

def create_test_images():
    """Create test images for alignment testing"""
    # Create a simple template image (white rectangle on black background)
    template = np.zeros((200, 300), dtype=np.uint8)
    cv2.rectangle(template, (50, 50), (250, 150), 255, -1)
    
    # Create a current image (slightly offset and rotated)
    current = np.zeros((200, 300), dtype=np.uint8)
    # Apply slight rotation and translation
    center = (150, 100)
    rotation_matrix = cv2.getRotationMatrix2D(center, 5, 1.0)  # 5 degree rotation
    rotation_matrix[0, 2] += 10  # 10 pixel translation in x
    rotation_matrix[1, 2] += 5   # 5 pixel translation in y
    current = cv2.warpAffine(template, rotation_matrix, (300, 200))
    
    return template, current

def main():
    """Main test function"""
    print("=== Testing Debug Logging for Alignment Algorithm ===")
    
    # Create alignment detector
    detector = AdvancedAlignmentDetector()
    
    # Enable debug logging
    detector.enable_debug_logging("DEBUG")
    
    # Create test images
    template_img, current_img = create_test_images()
    
    print("\n1. Adding master template...")
    # Add template
    success = detector.add_master_template("test_template", template_img, {"test": True})
    print(f"Template added: {success}")
    
    print("\n2. Performing alignment detection...")
    # Perform alignment
    result = detector.detect_alignment(current_img, "test_template", AlignmentMethod.HYBRID)
    
    if result:
        print(f"\nAlignment Result:")
        print(f"  Success: {result.success}")
        print(f"  Match: {result.percent_match:.2f}%")
        print(f"  Confidence: {result.confidence:.4f}")
        print(f"  Position offset: {result.position_offset}")
        print(f"  Rotation offset: {result.rotation_offset:.2f}°")
        print(f"  Scale factor: {result.scale_factor:.4f}")
        print(f"  Instructions: {result.instructions}")
    else:
        print("Alignment failed!")
    
    print("\n3. Debug information:")
    debug_info = detector.get_debug_info()
    print(f"  Debug enabled: {debug_info['debug_enabled']}")
    print(f"  Templates count: {debug_info['templates_count']}")
    print(f"  Template IDs: {debug_info['template_ids']}")
    
    print("\n4. Debug images saved to 'debug_images/' directory")
    print("   - Check the saved images to see what the algorithm is processing")
    
    # Optionally cleanup debug images
    # detector.cleanup_debug_images()
    
    print("\n=== Test Complete ===")

if __name__ == "__main__":
    main()
