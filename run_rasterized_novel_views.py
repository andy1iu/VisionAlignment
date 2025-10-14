#!/usr/bin/env python3
"""
Run novel view synthesis on rasterized templates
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

def test_rasterized_template(template_path, template_name):
    """Test novel view synthesis on a rasterized template"""
    print(f"\n🔄 Testing {template_name}...")
    
    # Load template
    template = cv2.imread(template_path)
    if template is None:
        print(f"Error: Could not load {template_path}")
        return False
    
    print(f"Template loaded: {template.shape}")
    
    # Create synthesizer
    synthesizer = FixedNovelViewSynthesizer()
    
    # Generate viewpoints
    viewpoints = synthesizer.generate_automotive_viewpoints()
    
    # Create output directory
    output_dir = f"novel_views_{template_name}"
    os.makedirs(output_dir, exist_ok=True)
    
    # Generate synthesized views
    print(f"Generating novel views for {template_name}...")
    image_paths = []
    
    for i, viewpoint in enumerate(viewpoints):
        print(f"  Generating view {i+1}/{len(viewpoints)}: {viewpoint.name}")
        
        # Synthesize view
        result = synthesizer.synthesize_view(template, viewpoint)
        
        # Save image
        output_filename = f"novel_view_{i+1:02d}_{viewpoint.name.replace(' ', '_').replace('/', '_')}.png"
        output_path = os.path.join(output_dir, output_filename)
        
        cv2.imwrite(output_path, result.synthesized_image)
        image_paths.append(output_path)
    
    # Create video
    print(f"Creating video for {template_name}...")
    video_path = f"novel_view_synthesis_{template_name}.mp4"
    
    if create_video_from_images(image_paths, video_path, fps=1.5):
        print(f"✅ Successfully created video: {video_path}")
        
        # Get video file size
        video_size = os.path.getsize(video_path) / (1024 * 1024)  # MB
        print(f"📊 Video file size: {video_size:.1f} MB")
        
        return True
    else:
        print(f"❌ Failed to create video for {template_name}")
        return False

def main():
    print("🎨 Testing novel view synthesis on rasterized templates...")
    
    # Check if rasterized output exists
    rasterized_dir = "rasterized_output"
    if not os.path.exists(rasterized_dir):
        print(f"Error: {rasterized_dir} not found. Please run rasterize_image.py first.")
        return
    
    # Test different rasterized templates
    templates_to_test = [
        ("rasterized_output/rasterized_vector.png", "vector"),
        ("rasterized_output/rasterized_features.png", "features"),
        ("rasterized_output/rasterized_contrast.png", "contrast"),
        ("rasterized_output/rasterized_original.png", "original")
    ]
    
    results = []
    
    for template_path, template_name in templates_to_test:
        if os.path.exists(template_path):
            success = test_rasterized_template(template_path, template_name)
            results.append((template_name, success))
        else:
            print(f"⚠️  Template not found: {template_path}")
            results.append((template_name, False))
    
    # Summary
    print("\n📋 Results Summary:")
    print("=" * 50)
    for template_name, success in results:
        status = "✅ Success" if success else "❌ Failed"
        print(f"  {template_name:12s}: {status}")
    
    # Find the best template
    successful_templates = [name for name, success in results if success]
    if successful_templates:
        print(f"\n🏆 Best templates: {', '.join(successful_templates)}")
    else:
        print("\n⚠️  No templates produced successful videos")

if __name__ == "__main__":
    main()
