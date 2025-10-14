#!/usr/bin/env python3
"""
Debug script to check novel view synthesis frames
"""

import cv2
import numpy as np
import os
import sys
from pathlib import Path

# Add backend to path
sys.path.append('backend')

from novel_view_synthesis import NovelViewSynthesizer, Viewpoint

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
    
    return {
        'size': os.path.getsize(frame_path),
        'dimensions': f"{w}x{h}x{c}",
        'total_pixels': total_pixels,
        'non_black_pixels': non_black_pixels,
        'black_pixels': black_pixels,
        'black_percentage': (black_pixels / total_pixels) * 100,
        'has_content': has_content
    }

def main():
    print("🔍 Analyzing novel view synthesis frames...")
    
    # Check all output directories
    dirs_to_check = ['novel_view_output', 'novel_view_output_image2', 'fixed_novel_view_output']
    
    for output_dir in dirs_to_check:
        if not os.path.exists(output_dir):
            print(f"❌ Directory not found: {output_dir}")
            continue
            
        print(f"\n📁 Analyzing {output_dir}:")
        print("=" * 60)
        
        # Get all frame files
        frame_files = sorted([f for f in os.listdir(output_dir) if ('novel_view_' in f or 'fixed_novel_view_' in f) and f.endswith('.png')])
        
        if not frame_files:
            print("   No frame files found")
            continue
        
        print(f"   Found {len(frame_files)} frame files")
        
        # Analyze each frame
        for i, frame_file in enumerate(frame_files):
            frame_path = os.path.join(output_dir, frame_file)
            analysis = analyze_frame(frame_path)
            
            if isinstance(analysis, str):
                print(f"   {i+1:2d}. {frame_file}: {analysis}")
            else:
                status = "✅" if analysis['has_content'] else "⚠️ "
                print(f"   {i+1:2d}. {frame_file}: {status} {analysis['size']:5d} bytes, "
                      f"{analysis['black_percentage']:5.1f}% black, "
                      f"{analysis['dimensions']}")
        
        # Check for missing frames
        expected_frames = 16
        if len(frame_files) < expected_frames:
            print(f"\n⚠️  Missing frames: Expected {expected_frames}, found {len(frame_files)}")
            
            # Check which frame numbers are missing
            frame_numbers = []
            for frame_file in frame_files:
                try:
                    num = int(frame_file.split('_')[2])
                    frame_numbers.append(num)
                except:
                    pass
            
            missing = []
            for i in range(1, expected_frames + 1):
                if i not in frame_numbers:
                    missing.append(i)
            
            if missing:
                print(f"   Missing frame numbers: {missing}")

if __name__ == "__main__":
    main()
