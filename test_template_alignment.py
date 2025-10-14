#!/usr/bin/env python3
"""
Test script to use alignment API with template-1.png as master and template-2.png as current image
"""

import requests
import base64
import json
import cv2
import numpy as np

def encode_image_to_base64(image_path):
    """Convert image file to base64 string"""
    with open(image_path, 'rb') as image_file:
        return base64.b64encode(image_file.read()).decode('utf-8')

def main():
    base_url = "http://localhost:8000"
    
    print("=== Testing Alignment API with Template Images ===")
    
    # Step 1: Add template-1.png as master template
    print("\n1. Adding template-1.png as master template...")
    template1_data = encode_image_to_base64("template-1.png")
    
    add_template_response = requests.post(f"{base_url}/alignment/template", 
        json={
            "template_id": "TEMPLATE-1",
            "image_data": template1_data,
            "metadata": {
                "description": "Master template from template-1.png",
                "created_at": "2024-01-01T00:00:00Z"
            }
        }
    )
    
    if add_template_response.status_code == 200:
        print("✅ Template-1 added successfully")
    else:
        print(f"❌ Failed to add template-1: {add_template_response.status_code} - {add_template_response.text}")
        return
    
    # Step 2: Check if camera is available
    print("\n2. Checking camera availability...")
    try:
        frame_response = requests.get(f"{base_url}/camera/frame")
        if frame_response.status_code == 200:
            print("✅ Camera frame available")
        else:
            print(f"⚠️  Camera not available (status: {frame_response.status_code})")
            print("   This is expected if no physical camera is connected")
    except Exception as e:
        print(f"⚠️  Camera error: {e}")
        print("   This is expected if no physical camera is connected")
    
    # Step 3: Perform alignment detection with template-2.png as test image
    print("\n3. Performing alignment detection with template-2.png as test image...")
    template2_data = encode_image_to_base64("template-2.png")
    
    alignment_response = requests.post(f"{base_url}/alignment/detect-test",
        json={
            "template_id": "TEMPLATE-1",
            "test_image_data": template2_data
        }
    )
    
    if alignment_response.status_code == 200:
        alignment_result = alignment_response.json()
        print("✅ Alignment detection successful!")
        print("\n=== ALIGNMENT RESULTS ===")
        print(f"Success: {alignment_result['success']}")
        print(f"Match Percentage: {alignment_result['percent_match']}%")
        print(f"Confidence: {alignment_result['confidence']}")
        print(f"Method Used: {alignment_result['method_used']}")
        print(f"Position Offset: {alignment_result['position_offset']}")
        print(f"Rotation Offset: {alignment_result['rotation_offset']}°")
        print(f"Scale Factor: {alignment_result['scale_factor']}")
        print(f"Keypoints Matched: {alignment_result['keypoints_matched']}")
        print(f"Processing Time: {alignment_result['processing_time']}ms")
        print(f"Instructions: {alignment_result['instructions']}")
        print(f"Timestamp: {alignment_result['timestamp']}")
        
        if 'error' in alignment_result:
            print(f"Error: {alignment_result['error']}")
    else:
        print(f"❌ Alignment detection failed: {alignment_response.status_code} - {alignment_response.text}")
    
    # Step 4: List available templates
    print("\n4. Checking available templates...")
    templates_response = requests.get(f"{base_url}/alignment/templates")
    if templates_response.status_code == 200:
        templates = templates_response.json()
        print(f"✅ Available templates: {templates}")
    else:
        print(f"❌ Failed to get templates: {templates_response.status_code}")

if __name__ == "__main__":
    main()
