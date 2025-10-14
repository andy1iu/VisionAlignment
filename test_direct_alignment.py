#!/usr/bin/env python3
"""
Direct test of alignment algorithm with template-1.png as master and template-2.png as current image
"""

import cv2
import numpy as np
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

def load_image(image_path):
    """Load image using OpenCV"""
    img = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"Could not load image: {image_path}")
    return img

def main():
    print("=== Direct Alignment Algorithm Test ===")
    print("Using template-1.png as master and template-2.png as current image")
    
    try:
        # Load images
        print("\n1. Loading images...")
        master_image = load_image("template-1.png")
        current_image = load_image("template-2.png")
        
        print(f"✅ Master image loaded: {master_image.shape}")
        print(f"✅ Current image loaded: {current_image.shape}")
        
        # Initialize alignment detector
        print("\n2. Initializing alignment detector...")
        detector = AdvancedAlignmentDetector()
        
        # Add master template
        print("\n3. Adding master template...")
        detector.add_master_template("TEMPLATE-1", master_image, {
            "description": "Master template from template-1.png",
            "created_at": "2024-01-01T00:00:00Z"
        })
        print("✅ Master template added successfully")
        
        # Perform alignment detection
        print("\n4. Performing alignment detection...")
        result = detector.detect_alignment(current_image, "TEMPLATE-1", AlignmentMethod.TEMPLATE_MATCHING)
        
        if result is None:
            print("❌ No alignment detected")
            return
        
        # Display results
        print("\n=== ALIGNMENT RESULTS ===")
        print(f"Success: {result.success}")
        print(f"Match Percentage: {result.percent_match:.2f}%")
        print(f"Confidence: {result.confidence:.2f}")
        print(f"Method Used: {result.method_used}")
        print(f"Position Offset: [{result.position_offset[0]:.2f}, {result.position_offset[1]:.2f}]")
        print(f"Rotation Offset: {result.rotation_offset:.2f}°")
        print(f"Scale Factor: {result.scale_factor:.2f}")
        print(f"Keypoints Matched: {result.keypoints_matched}")
        print(f"Processing Time: {result.processing_time:.2f}ms")
        print(f"Instructions: {result.instructions}")
        print(f"Timestamp: {result.timestamp}")
        
        # Test different alignment methods
        print("\n5. Testing different alignment methods...")
        
        methods = [
            (AlignmentMethod.TEMPLATE_MATCHING, "Template Matching"),
            (AlignmentMethod.ORB_FEATURES, "ORB Features"),
            (AlignmentMethod.SIFT_FEATURES, "SIFT Features"),
            (AlignmentMethod.HARRIS_CORNERS, "Harris Corners")
        ]
        
        for method, name in methods:
            try:
                result = detector.detect_alignment(current_image, "TEMPLATE-1", method)
                if result:
                    print(f"✅ {name}: {result.percent_match:.2f}% match, {result.processing_time:.2f}ms")
                else:
                    print(f"❌ {name}: No match detected")
            except Exception as e:
                print(f"❌ {name}: Error - {e}")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()
