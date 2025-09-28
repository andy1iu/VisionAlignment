#!/usr/bin/env python3
"""
Test script for alignment API endpoints
"""

import requests
import json
import base64
import cv2
import numpy as np

BASE_URL = "http://localhost:8000"

def test_alignment_endpoints():
    """Test all alignment API endpoints"""
    
    print("Testing Alignment API Endpoints")
    print("=" * 40)
    
    # Test 1: Get alignment methods
    print("\n1. Testing /alignment/methods")
    try:
        response = requests.get(f"{BASE_URL}/alignment/methods")
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")
    
    # Test 2: Get templates (should be empty initially)
    print("\n2. Testing /alignment/templates")
    try:
        response = requests.get(f"{BASE_URL}/alignment/templates")
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")
    
    # Test 3: Add a test template
    print("\n3. Testing /alignment/template (adding test template)")
    try:
        # Create a simple test image
        test_image = np.ones((100, 100, 3), dtype=np.uint8) * 128
        test_image[20:80, 20:80] = [255, 255, 255]  # White square in center
        
        # Encode as base64
        _, buffer = cv2.imencode('.jpg', test_image)
        image_base64 = base64.b64encode(buffer).decode('utf-8')
        
        template_data = {
            "template_id": "TEST_TEMPLATE",
            "image_data": image_base64,
            "metadata": {
                "description": "Test template",
                "created_by": "test_script"
            }
        }
        
        response = requests.post(f"{BASE_URL}/alignment/template", json=template_data)
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")
    
    # Test 4: Get templates again (should now have our test template)
    print("\n4. Testing /alignment/templates (after adding template)")
    try:
        response = requests.get(f"{BASE_URL}/alignment/templates")
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")
    
    # Test 5: Test alignment detection
    print("\n5. Testing /alignment/detect")
    try:
        detect_data = {
            "template_id": "TEST_TEMPLATE",
            "method": "hybrid"
        }
        
        response = requests.post(f"{BASE_URL}/alignment/detect", json=detect_data)
        print(f"Status: {response.status_code}")
        print(f"Response: {response.json()}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_alignment_endpoints()
