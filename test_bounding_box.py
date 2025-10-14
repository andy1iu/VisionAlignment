#!/usr/bin/env python3
"""
Bounding Box Detection Test using existing alignment algorithm
Detects objects in template-1.png and draws bounding boxes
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

def detect_objects_with_bounding_boxes(image, detector, template_id):
    """Detect objects and return bounding box information"""
    # Preprocess image for detection
    processed_image = detector._preprocess_image(image)
    
    # Get template from detector
    template = detector.master_templates.get(template_id)
    if not template:
        print(f"Template {template_id} not found")
        return None, None
    
    # Perform template matching to find objects
    result = detector._template_matching_alignment(processed_image, template)
    
    if not result:
        print("No objects detected")
        return None, None
    
    # Calculate bounding box from template matching result
    template_img = template.image
    h, w = template_img.shape[:2]
    
    # Get the matched location
    match_x, match_y = result.position_offset
    
    # Calculate bounding box coordinates
    # Note: position_offset is relative to image center, we need to convert to absolute coordinates
    img_center_x = image.shape[1] // 2
    img_center_y = image.shape[0] // 2
    
    # Convert relative offset to absolute coordinates
    abs_x = img_center_x + match_x
    abs_y = img_center_y + match_y
    
    # Calculate bounding box
    x1 = int(abs_x - w // 2)
    y1 = int(abs_y - h // 2)
    x2 = int(abs_x + w // 2)
    y2 = int(abs_y + h // 2)
    
    # Ensure bounding box is within image bounds
    x1 = max(0, min(x1, image.shape[1]))
    y1 = max(0, min(y1, image.shape[0]))
    x2 = max(0, min(x2, image.shape[1]))
    y2 = max(0, min(y2, image.shape[0]))
    
    bounding_box = (x1, y1, x2, y2)
    
    return result, bounding_box

def draw_bounding_boxes(image, bounding_boxes, results):
    """Draw bounding boxes on image"""
    result_image = image.copy()
    
    for i, (bbox, result) in enumerate(zip(bounding_boxes, results)):
        x1, y1, x2, y2 = bbox
        
        # Draw bounding box
        cv2.rectangle(result_image, (x1, y1), (x2, y2), (0, 255, 0), 2)
        
        # Draw confidence text
        confidence_text = f"Match: {result.percent_match:.1f}%"
        cv2.putText(result_image, confidence_text, (x1, y1 - 10), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        
        # Draw position offset
        offset_text = f"Offset: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f})"
        cv2.putText(result_image, offset_text, (x1, y2 + 20), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 0), 1)
        
        # Draw rotation
        rotation_text = f"Rotation: {result.rotation_offset:.1f}°"
        cv2.putText(result_image, rotation_text, (x1, y2 + 40), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 0), 1)
    
    return result_image

def main():
    print("=== Bounding Box Detection Test ===")
    print("Using existing alignment algorithm to detect objects in template-1.png")
    
    try:
        # Load template-1.png as the source image
        print("\n1. Loading template-1.png...")
        image = load_image("template-1.png")
        print(f"✅ Image loaded: {image.shape}")
        
        # Initialize alignment detector
        print("\n2. Initializing alignment detector...")
        detector = AdvancedAlignmentDetector()
        
        # Add template-1 as a master template (self-reference for object detection)
        print("\n3. Adding template-1 as master template...")
        detector.add_master_template("TEMPLATE-1", image, {
            "description": "Master template for object detection",
            "created_at": "2024-01-01T00:00:00Z"
        })
        print("✅ Master template added successfully")
        
        # Detect objects using template matching
        print("\n4. Detecting objects with bounding boxes...")
        result, bounding_box = detect_objects_with_bounding_boxes(image, detector, "TEMPLATE-1")
        
        if result and bounding_box:
            print("✅ Object detected!")
            print(f"   Bounding box: {bounding_box}")
            print(f"   Match percentage: {result.percent_match:.2f}%")
            print(f"   Position offset: {result.position_offset}")
            print(f"   Rotation offset: {result.rotation_offset:.2f}°")
            print(f"   Scale factor: {result.scale_factor:.2f}")
            
            # Draw bounding box on image
            print("\n5. Drawing bounding box...")
            result_image = draw_bounding_boxes(image, [bounding_box], [result])
            
            # Save result
            output_path = "template-1_with_bounding_box.png"
            cv2.imwrite(output_path, result_image)
            print(f"✅ Result saved as: {output_path}")
            
            # Display image (if possible)
            try:
                cv2.imshow("Object Detection Result", result_image)
                print("\nPress any key to close the image window...")
                cv2.waitKey(0)
                cv2.destroyAllWindows()
            except:
                print("Note: Could not display image (no display available)")
            
        else:
            print("❌ No objects detected")
            
        # Test with different alignment methods
        print("\n6. Testing different alignment methods...")
        methods = [
            (AlignmentMethod.TEMPLATE_MATCHING, "Template Matching"),
            (AlignmentMethod.SIFT_FEATURES, "SIFT Features"),
            (AlignmentMethod.ORB_FEATURES, "ORB Features"),
            (AlignmentMethod.HARRIS_CORNERS, "Harris Corners")
        ]
        
        for method, name in methods:
            try:
                result = detector.detect_alignment(image, "TEMPLATE-1", method)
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
