#!/usr/bin/env python3
"""
Analyze the quality of rasterized novel view frames
"""

import cv2
import numpy as np
import os
import sys
from pathlib import Path

def analyze_frame(frame_path):
    """Analyze a single frame to see what's in it"""
    if not os.path.exists(frame_path):
        return f"File not found: {frame_path}"
    
    image = cv2.imread(frame_path)
    if image is None:
        return f"Could not read image: {frame_path}"
    
    # Get image properties
    h, w, c = image.shape
    total_pixels = h * w * c
    
    # Count non-black pixels
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    non_black_pixels = np.count_nonzero(gray)
    black_pixels = total_pixels - non_black_pixels
    
    # Check for any content
    has_content = non_black_pixels > (total_pixels * 0.01)  # More than 1% non-black
    
    # Count colored pixels (non-black, non-white)
    colored_pixels = 0
    for channel in range(c):
        channel_data = image[:, :, channel]
        colored_pixels += np.count_nonzero((channel_data > 10) & (channel_data < 245))
    
    return {
        'size': os.path.getsize(frame_path),
        'dimensions': f"{w}x{h}x{c}",
        'total_pixels': total_pixels,
        'non_black_pixels': non_black_pixels,
        'black_pixels': black_pixels,
        'black_percentage': (black_pixels / total_pixels) * 100,
        'colored_pixels': colored_pixels,
        'colored_percentage': (colored_pixels / total_pixels) * 100,
        'has_content': has_content
    }

def main():
    print("🔍 Analyzing rasterized novel view synthesis frames...")
    
    # Check all novel view output directories
    dirs_to_check = [
        'novel_views_vector',
        'novel_views_features', 
        'novel_views_contrast',
        'novel_views_original'
    ]
    
    for output_dir in dirs_to_check:
        if not os.path.exists(output_dir):
            print(f"❌ Directory not found: {output_dir}")
            continue
            
        print(f"\n📁 Analyzing {output_dir}:")
        print("=" * 60)
        
        # Get all frame files
        frame_files = sorted([f for f in os.listdir(output_dir) if f.startswith('novel_view_') and f.endswith('.png')])
        
        if not frame_files:
            print("   No frame files found")
            continue
        
        print(f"   Found {len(frame_files)} frame files")
        
        # Analyze each frame
        content_frames = 0
        for i, frame_file in enumerate(frame_files):
            frame_path = os.path.join(output_dir, frame_file)
            analysis = analyze_frame(frame_path)
            
            if isinstance(analysis, str):
                print(f"   {i+1:2d}. {frame_file}: {analysis}")
            else:
                status = "✅" if analysis['has_content'] else "⚠️ "
                if analysis['has_content']:
                    content_frames += 1
                
                print(f"   {i+1:2d}. {frame_file}: {status} {analysis['size']:5d} bytes, "
                      f"{analysis['black_percentage']:5.1f}% black, "
                      f"{analysis['colored_percentage']:5.1f}% colored, "
                      f"{analysis['dimensions']}")
        
        # Summary for this directory
        content_percentage = (content_frames / len(frame_files)) * 100
        print(f"\n   📊 Summary: {content_frames}/{len(frame_files)} frames have content ({content_percentage:.1f}%)")
        
        if content_percentage >= 80:
            print("   🏆 Excellent: Most frames have good content!")
        elif content_percentage >= 50:
            print("   ✅ Good: Many frames have content")
        elif content_percentage >= 25:
            print("   ⚠️  Fair: Some frames have content")
        else:
            print("   ❌ Poor: Most frames are empty")

if __name__ == "__main__":
    main()
