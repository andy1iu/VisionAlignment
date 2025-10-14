#!/usr/bin/env python3
"""
Rasterize image-2.png for better 3D processing and novel view synthesis
"""

import cv2
import numpy as np
import os
from pathlib import Path

def detect_features(image):
    """Detect key features in the image for rasterization"""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    
    # Detect edges
    edges = cv2.Canny(gray, 50, 150)
    
    # Find contours
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    # Find the largest contour (likely the main object)
    if contours:
        largest_contour = max(contours, key=cv2.contourArea)
        return largest_contour, edges
    else:
        return None, edges

def create_rasterized_template(image, contour, output_size=(640, 480)):
    """Create a rasterized template from the detected features"""
    h, w = output_size
    
    # Create a clean template
    template = np.zeros((h, w, 3), dtype=np.uint8)
    
    if contour is not None:
        # Get bounding box of the contour
        x, y, w_contour, h_contour = cv2.boundingRect(contour)
        
        # Scale the contour to fit the template
        scale_x = w / image.shape[1]
        scale_y = h / image.shape[0]
        
        # Scale the contour points
        scaled_contour = contour.copy()
        scaled_contour[:, :, 0] = (scaled_contour[:, :, 0] * scale_x).astype(int)
        scaled_contour[:, :, 1] = (scaled_contour[:, :, 1] * scale_y).astype(int)
        
        # Draw the contour
        cv2.drawContours(template, [scaled_contour], -1, (0, 255, 0), 2)
        
        # Fill the contour
        cv2.fillPoly(template, [scaled_contour], (0, 255, 0))
        
        # Add corner markers
        corners = cv2.approxPolyDP(contour, 0.02 * cv2.arcLength(contour, True), True)
        for i, corner in enumerate(corners):
            corner_scaled = (int(corner[0][0] * scale_x), int(corner[0][1] * scale_y))
            cv2.circle(template, corner_scaled, 8, (255, 0, 0), -1)
            cv2.putText(template, str(i+1), (corner_scaled[0]-5, corner_scaled[1]+5), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)
        
        # Add center point
        M = cv2.moments(contour)
        if M["m00"] != 0:
            cx = int(M["m10"] / M["m00"] * scale_x)
            cy = int(M["m01"] / M["m00"] * scale_y)
            cv2.circle(template, (cx, cy), 15, (0, 255, 255), 3)
            cv2.line(template, (cx-20, cy), (cx+20, cy), (255, 255, 255), 2)
            cv2.line(template, (cx, cy-20), (cx, cy+20), (255, 255, 255), 2)
    
    return template

def create_vectorized_template(image, contour, output_size=(640, 480)):
    """Create a vectorized template with clean geometric shapes"""
    h, w = output_size
    
    # Create a clean template
    template = np.zeros((h, w, 3), dtype=np.uint8)
    
    if contour is not None:
        # Get bounding box
        x, y, w_contour, h_contour = cv2.boundingRect(contour)
        
        # Scale to fit template
        scale_x = w / image.shape[1]
        scale_y = h / image.shape[0]
        
        # Create a simplified rectangle based on the bounding box
        rect_x = int(x * scale_x)
        rect_y = int(y * scale_y)
        rect_w = int(w_contour * scale_x)
        rect_h = int(h_contour * scale_y)
        
        # Draw the main rectangle
        cv2.rectangle(template, (rect_x, rect_y), (rect_x + rect_w, rect_y + rect_h), (0, 255, 0), 3)
        
        # Add corner markers
        corners = [
            (rect_x, rect_y),  # Top-left
            (rect_x + rect_w, rect_y),  # Top-right
            (rect_x + rect_w, rect_y + rect_h),  # Bottom-right
            (rect_x, rect_y + rect_h)  # Bottom-left
        ]
        
        for i, corner in enumerate(corners):
            cv2.circle(template, corner, 8, (255, 0, 0), -1)
            cv2.putText(template, str(i+1), (corner[0]-5, corner[1]+5), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)
        
        # Add center point
        center_x = rect_x + rect_w // 2
        center_y = rect_y + rect_h // 2
        cv2.circle(template, (center_x, center_y), 15, (0, 255, 255), 3)
        cv2.line(template, (center_x-20, center_y), (center_x+20, center_y), (255, 255, 255), 2)
        cv2.line(template, (center_x, center_y-20), (center_x, center_y+20), (255, 255, 255), 2)
        
        # Add edge midpoints
        edge_points = [
            (center_x, rect_y),  # Top edge
            (rect_x + rect_w, center_y),  # Right edge
            (center_x, rect_y + rect_h),  # Bottom edge
            (rect_x, center_y)  # Left edge
        ]
        
        for i, point in enumerate(edge_points):
            cv2.circle(template, point, 5, (255, 255, 0), -1)
    
    return template

def create_high_contrast_template(image, output_size=(640, 480)):
    """Create a high-contrast rasterized template"""
    h, w = output_size
    
    # Resize image to output size
    resized = cv2.resize(image, (w, h))
    
    # Convert to grayscale
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    
    # Apply threshold to create high contrast
    _, binary = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY)
    
    # Convert back to 3-channel
    template = cv2.cvtColor(binary, cv2.COLOR_GRAY2BGR)
    
    # Apply color mapping
    template[:, :, 0] = 0  # Blue channel
    template[:, :, 1] = binary  # Green channel
    template[:, :, 2] = 0  # Red channel
    
    return template

def main():
    # Load the image
    image_path = "image-2.png"
    if not os.path.exists(image_path):
        print(f"Error: {image_path} not found")
        return
    
    print(f"Loading image: {image_path}")
    image = cv2.imread(image_path)
    if image is None:
        print(f"Error: Could not load image {image_path}")
        return
    
    print(f"Original image size: {image.shape}")
    
    # Create output directory
    output_dir = "rasterized_output"
    os.makedirs(output_dir, exist_ok=True)
    
    # Detect features
    print("Detecting features...")
    contour, edges = detect_features(image)
    
    if contour is not None:
        print(f"Detected contour with {len(contour)} points")
    else:
        print("No significant contour detected")
    
    # Create different rasterized versions
    print("Creating rasterized templates...")
    
    # 1. Feature-based rasterization
    feature_template = create_rasterized_template(image, contour)
    cv2.imwrite(os.path.join(output_dir, "rasterized_features.png"), feature_template)
    print("  Saved: rasterized_features.png")
    
    # 2. Vectorized rasterization
    vector_template = create_vectorized_template(image, contour)
    cv2.imwrite(os.path.join(output_dir, "rasterized_vector.png"), vector_template)
    print("  Saved: rasterized_vector.png")
    
    # 3. High contrast rasterization
    contrast_template = create_high_contrast_template(image)
    cv2.imwrite(os.path.join(output_dir, "rasterized_contrast.png"), contrast_template)
    print("  Saved: rasterized_contrast.png")
    
    # 4. Edge detection
    cv2.imwrite(os.path.join(output_dir, "rasterized_edges.png"), edges)
    print("  Saved: rasterized_edges.png")
    
    # 5. Original resized
    resized_original = cv2.resize(image, (640, 480))
    cv2.imwrite(os.path.join(output_dir, "rasterized_original.png"), resized_original)
    print("  Saved: rasterized_original.png")
    
    print(f"\n✅ Rasterization complete! Files saved in: {output_dir}/")
    
    # Show file sizes
    print("\n📊 File sizes:")
    for filename in os.listdir(output_dir):
        filepath = os.path.join(output_dir, filename)
        size = os.path.getsize(filepath)
        print(f"  {filename}: {size:,} bytes")

if __name__ == "__main__":
    main()
