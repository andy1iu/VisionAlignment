#!/usr/bin/env python3
"""
Run fixed novel view synthesis on image-2.png and generate a video
"""

import cv2
import numpy as np
import os
import sys
from pathlib import Path

# Add backend to path
sys.path.append('backend')

from fixed_novel_view_synthesis import FixedNovelViewSynthesizer, Viewpoint

def create_video_from_images(image_paths, output_path, fps=2.0):
    """Create a video from a list of image paths"""
    if not image_paths:
        print("No images to create video from")
        return False
    
    # Read first image to get dimensions
    first_image = cv2.imread(image_paths[0])
    if first_image is None:
        print(f"Could not read first image: {image_paths[0]}")
        return False
    
    height, width, channels = first_image.shape
    
    # Define codec and create VideoWriter
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    video_writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
    
    if not video_writer.isOpened():
        print(f"Could not create video writer for {output_path}")
        return False
    
    print(f"Creating video with {len(image_paths)} frames at {fps} FPS...")
    
    for i, image_path in enumerate(image_paths):
        image = cv2.imread(image_path)
        if image is None:
            print(f"Warning: Could not read image {i+1}: {image_path}")
            continue
        
        # Resize image to match first image dimensions
        image = cv2.resize(image, (width, height))
        
        # Add frame number overlay
        cv2.putText(image, f"Frame {i+1}/{len(image_paths)}", (10, height - 20), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        video_writer.write(image)
        print(f"Processed frame {i+1}/{len(image_paths)}")
    
    video_writer.release()
    print(f"Video saved to: {output_path}")
    return True

def main():
    # Check if image-2.png exists
    image_path = "image-2.png"
    if not os.path.exists(image_path):
        print(f"Error: {image_path} not found")
        return
    
    print(f"Loading template image: {image_path}")
    template = cv2.imread(image_path)
    if template is None:
        print(f"Error: Could not load image {image_path}")
        return
    
    print(f"Template image loaded: {template.shape}")
    
    # Create synthesizer
    print("Initializing fixed novel view synthesizer...")
    synthesizer = FixedNovelViewSynthesizer()
    
    # Generate automotive viewpoints
    print("Generating automotive viewpoints...")
    viewpoints = synthesizer.generate_automotive_viewpoints()
    print(f"Generated {len(viewpoints)} viewpoints")
    
    # Create output directory
    output_dir = "fixed_novel_view_output"
    os.makedirs(output_dir, exist_ok=True)
    
    # Generate synthesized views
    print("Generating novel views...")
    image_paths = []
    
    for i, viewpoint in enumerate(viewpoints):
        print(f"Generating view {i+1}/{len(viewpoints)}: {viewpoint.name}")
        
        # Synthesize view
        result = synthesizer.synthesize_view(template, viewpoint)
        
        # Save image
        output_filename = f"fixed_novel_view_{i+1:02d}_{viewpoint.name.replace(' ', '_').replace('/', '_')}.png"
        output_path = os.path.join(output_dir, output_filename)
        
        cv2.imwrite(output_path, result.synthesized_image)
        image_paths.append(output_path)
        
        print(f"  Saved: {output_filename} (confidence: {result.confidence:.2f})")
    
    # Create video
    print("\nCreating video from synthesized views...")
    video_path = "fixed_novel_view_synthesis_video.mp4"
    
    if create_video_from_images(image_paths, video_path, fps=1.5):
        print(f"\n✅ Successfully created video: {video_path}")
        print(f"📁 Individual frames saved in: {output_dir}/")
        
        # Get video file size
        video_size = os.path.getsize(video_path) / (1024 * 1024)  # MB
        print(f"📊 Video file size: {video_size:.1f} MB")
    else:
        print("❌ Failed to create video")
    
    # Create a summary of viewpoints
    print("\n📋 Generated viewpoints:")
    for i, viewpoint in enumerate(viewpoints):
        print(f"  {i+1:2d}. {viewpoint.name:20s} - Az: {viewpoint.azimuth:6.1f}°, El: {viewpoint.elevation:6.1f}°, Dist: {viewpoint.distance:6.1f}")

if __name__ == "__main__":
    main()
