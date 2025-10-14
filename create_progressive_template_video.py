#!/usr/bin/env python3
"""
Create a progressive video using templates 1-6 with novel view synthesis
Each template is shown with multiple 3D viewpoints before moving to the next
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
        
        # Add frame number and template info overlay
        cv2.putText(image, f"Frame {i+1}/{len(image_paths)}", (10, height - 20), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        video_writer.write(image)
        print(f"Processed frame {i+1}/{len(image_paths)}")
    
    video_writer.release()
    print(f"Video saved to: {output_path}")
    return True

def generate_template_views(template_path, template_name, synthesizer, viewpoints_per_template=4):
    """Generate novel views for a single template"""
    print(f"\n🔄 Processing {template_name}...")
    
    # Load template
    template = cv2.imread(template_path)
    if template is None:
        print(f"Error: Could not load {template_path}")
        return []
    
    print(f"Template loaded: {template.shape}")
    
    # Select key viewpoints for this template
    all_viewpoints = synthesizer.generate_automotive_viewpoints()
    selected_viewpoints = all_viewpoints[:viewpoints_per_template]  # Take first N viewpoints
    
    # Generate views
    views = []
    for i, viewpoint in enumerate(selected_viewpoints):
        print(f"  Generating view {i+1}/{len(selected_viewpoints)}: {viewpoint.name}")
        
        # Synthesize view
        result = synthesizer.synthesize_view(template, viewpoint)
        
        # Add template name overlay
        overlay_image = result.synthesized_image.copy()
        cv2.putText(overlay_image, f"{template_name}", (10, 30), 
                   cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)
        cv2.putText(overlay_image, f"View: {viewpoint.name}", (10, 60), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (200, 200, 200), 1)
        
        views.append(overlay_image)
    
    return views

def main():
    print("🎬 Creating progressive template video with novel view synthesis...")
    
    # Check which templates exist
    templates = []
    for i in range(1, 7):  # template-1.png to template-6.png
        template_path = f"template-{i}.png"
        if os.path.exists(template_path):
            templates.append((template_path, f"Template-{i}"))
            print(f"✅ Found: {template_path}")
        else:
            print(f"⚠️  Missing: {template_path}")
    
    if not templates:
        print("❌ No templates found!")
        return
    
    print(f"\n📋 Processing {len(templates)} templates...")
    
    # Create synthesizer
    synthesizer = FixedNovelViewSynthesizer()
    
    # Generate views for each template
    all_views = []
    for template_path, template_name in templates:
        views = generate_template_views(template_path, template_name, synthesizer, viewpoints_per_template=3)
        all_views.extend(views)
    
    if not all_views:
        print("❌ No views generated!")
        return
    
    # Create output directory
    output_dir = "progressive_template_output"
    os.makedirs(output_dir, exist_ok=True)
    
    # Save individual frames
    print(f"\n💾 Saving {len(all_views)} frames...")
    frame_paths = []
    for i, view in enumerate(all_views):
        frame_path = os.path.join(output_dir, f"progressive_frame_{i+1:03d}.png")
        cv2.imwrite(frame_path, view)
        frame_paths.append(frame_path)
        print(f"  Saved frame {i+1}/{len(all_views)}")
    
    # Create video
    print(f"\n🎥 Creating progressive video...")
    video_path = "progressive_template_novel_views.mp4"
    
    if create_video_from_images(frame_paths, video_path, fps=1.0):
        print(f"\n✅ Successfully created video: {video_path}")
        print(f"📁 Individual frames saved in: {output_dir}/")
        
        # Get video file size
        video_size = os.path.getsize(video_path) / (1024 * 1024)  # MB
        print(f"📊 Video file size: {video_size:.1f} MB")
        
        # Summary
        print(f"\n📋 Video Summary:")
        print(f"  • Templates processed: {len(templates)}")
        print(f"  • Total frames: {len(all_views)}")
        print(f"  • Frames per template: 3")
        print(f"  • Video duration: ~{len(all_views)/1.0:.1f} seconds")
        
        # List templates used
        print(f"\n🎯 Templates included:")
        for i, (_, template_name) in enumerate(templates):
            print(f"  {i+1}. {template_name}")
    else:
        print("❌ Failed to create video")

if __name__ == "__main__":
    main()
