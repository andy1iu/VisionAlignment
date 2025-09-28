#!/usr/bin/env python3
"""
Create Alignment Animation using Novel View Synthesis
Shows extreme position misalignment smoothly moving to perfect alignment
"""

import sys
import os
import numpy as np
import cv2

# Add backend to path
sys.path.append('backend')
from novel_view_synthesis import NovelViewSynthesizer, Viewpoint

def create_automotive_template():
    """Create automotive template - keep main green component, remove green box around crosshair"""
    template = np.zeros((300, 300, 3), dtype=np.uint8)
    
    # Main automotive component body - KEEP this green square
    cv2.rectangle(template, (50, 50), (250, 250), (0, 255, 0), -1)
    cv2.rectangle(template, (50, 50), (250, 250), (255, 255, 255), 3)
    
    # Center reference crosshair - clean version without green box around it
    center = (150, 150)
    cv2.circle(template, center, 20, (0, 255, 255), 3)
    cv2.line(template, (center[0]-30, center[1]), (center[0]+30, center[1]), (255, 255, 255), 3)
    cv2.line(template, (center[0], center[1]-30), (center[0], center[1]+30), (255, 255, 255), 3)
    
    # Corner mounting holes
    corner_holes = [(70, 70), (230, 70), (70, 230), (230, 230)]
    for i, (x, y) in enumerate(corner_holes, 1):
        cv2.circle(template, (x, y), 10, (255, 0, 0), -1)
        cv2.putText(template, str(i), (x-5, y+5), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
    
    # Part identification
    cv2.putText(template, "AUTO-001", (80, 30), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)
    cv2.putText(template, "FRONT", (120, 280), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
    
    return template

def create_alignment_animation():
    """Create animation showing alignment correction"""
    print("🎬 Creating Alignment Animation...")
    
    # Create synthesizer and template
    synthesizer = NovelViewSynthesizer()
    template = create_automotive_template()
    
    # Define start and end alignment states - EXACT same as visual_transformation_test/Combined_Extreme.png
    start_alignment = {
        "rotation_offset": 30.0,  # Exact same as Combined_Extreme
        "scale_factor": 0.7,      # Exact same as Combined_Extreme
        "position_offset": (30, -20),  # Exact same as Combined_Extreme
        "percent_match": 10.0     # Exact same as Combined_Extreme
    }
    
    end_alignment = {
        "rotation_offset": 0.0,
        "scale_factor": 1.0,
        "position_offset": (0, 0),     # Perfect position
        "percent_match": 99.0
    }
    
    # Create output directory
    os.makedirs("alignment_animation", exist_ok=True)
    
    # Front view for animation
    front_viewpoint = Viewpoint(0, 0, 200, "Front")
    
    # Create animation frames
    num_frames = 30  # 30 frames for smooth animation
    frames = []
    
    print(f"  📊 Generating {num_frames} animation frames...")
    
    for i in range(num_frames):
        # Calculate interpolation factor (0 to 1)
        t = i / (num_frames - 1)
        
        # Interpolate all transformations
        start_rotation = start_alignment["rotation_offset"]
        end_rotation = end_alignment["rotation_offset"]
        current_rotation = start_rotation + (end_rotation - start_rotation) * t
        
        start_scale = start_alignment["scale_factor"]
        end_scale = end_alignment["scale_factor"]
        current_scale = start_scale + (end_scale - start_scale) * t
        
        start_x, start_y = start_alignment["position_offset"]
        end_x, end_y = end_alignment["position_offset"]
        current_x = start_x + (end_x - start_x) * t
        current_y = start_y + (end_y - start_y) * t
        
        # Interpolate quality score
        start_quality = start_alignment["percent_match"]
        end_quality = end_alignment["percent_match"]
        current_quality = start_quality + (end_quality - start_quality) * t
        
        # Create current alignment state
        current_alignment = {
            "rotation_offset": current_rotation,
            "scale_factor": current_scale,
            "position_offset": (current_x, current_y),
            "percent_match": current_quality
        }
        
        # Generate view using novel view synthesis
        result = synthesizer.synthesize_view(template, front_viewpoint, current_alignment)
        
        # Add animation info to the frame
        frame = result.synthesized_image.copy()
        h, w = frame.shape[:2]
        
        # Ensure we have some content - if the frame is mostly black, add a fallback
        if np.mean(frame) < 10:  # Mostly black frame
            # Add a simple fallback representation
            center_x, center_y = w // 2, h // 2
            # Draw a simple automotive part representation
            cv2.rectangle(frame, (center_x - 50, center_y - 50), 
                         (center_x + 50, center_y + 50), (0, 150, 0), -1)
            cv2.rectangle(frame, (center_x - 50, center_y - 50), 
                         (center_x + 50, center_y + 50), (0, 255, 0), 2)
            cv2.circle(frame, (center_x, center_y), 15, (0, 255, 255), 2)
            cv2.line(frame, (center_x - 20, center_y), (center_x + 20, center_y), (255, 255, 255), 2)
            cv2.line(frame, (center_x, center_y - 20), (center_x, center_y + 20), (255, 255, 255), 2)
        
        # Add frame number
        cv2.putText(frame, f"Frame {i+1:02d}/{num_frames}", (10, 30), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
        
        # Add transformation info
        cv2.putText(frame, f"Rotation: {current_rotation:.1f}°", (10, 60), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        cv2.putText(frame, f"Scale: {current_scale:.2f}x", (10, 80), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        cv2.putText(frame, f"Position: ({current_x:.1f}, {current_y:.1f})", (10, 100), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        
        # Add quality info
        cv2.putText(frame, f"Quality: {current_quality:.1f}%", (10, 130), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        
        # Add progress bar
        progress_width = int(200 * t)
        cv2.rectangle(frame, (10, h - 40), (10 + progress_width, h - 20), (0, 255, 0), -1)
        cv2.rectangle(frame, (10, h - 40), (210, h - 20), (255, 255, 255), 2)
        cv2.putText(frame, f"Progress: {t*100:.0f}%", (220, h - 25), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        
        frames.append(frame)
        
        # Save individual frame
        frame_filename = f"alignment_animation/frame_{i+1:03d}.png"
        cv2.imwrite(frame_filename, frame)
    
    # Create side-by-side comparison showing start and end
    print("  📊 Creating start/end comparison...")
    start_result = synthesizer.synthesize_view(template, front_viewpoint, start_alignment)
    end_result = synthesizer.synthesize_view(template, front_viewpoint, end_alignment)
    
    create_start_end_comparison(start_result.synthesized_image, end_result.synthesized_image, 
                               start_alignment, end_alignment)
    
    # Create animation summary
    create_animation_summary(frames, start_alignment, end_alignment)
    
    print(f"  ✅ Generated {num_frames} animation frames")
    print("  ✅ Created start/end comparison")
    print("  ✅ Created animation summary")
    print("\n🎉 Alignment Animation Complete!")
    print("Check 'alignment_animation' folder for all results")

def create_start_end_comparison(start_img, end_img, start_align, end_align):
    """Create a side-by-side comparison of start and end states"""
    
    # Ensure both images are the same size
    h, w = start_img.shape[:2]
    end_img = cv2.resize(end_img, (w, h))
    
    # Create side-by-side image
    side_by_side = np.hstack([start_img, end_img])
    
    # Add divider line
    cv2.line(side_by_side, (w, 0), (w, h), (255, 255, 255), 4)
    
    # Add labels
    cv2.putText(side_by_side, "START - MISALIGNED", (10, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 0, 255), 3)
    cv2.putText(side_by_side, "END - PERFECT ALIGNMENT", (w + 10, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 255, 0), 3)
    
    # Add position details
    start_pos = start_align["position_offset"]
    end_pos = end_align["position_offset"]
    
    cv2.putText(side_by_side, f"Position: ({start_pos[0]:.0f}, {start_pos[1]:.0f})", (10, h - 60), 
               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
    cv2.putText(side_by_side, f"Position: ({end_pos[0]:.0f}, {end_pos[1]:.0f})", (w + 10, h - 60), 
               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
    
    # Add quality scores
    cv2.putText(side_by_side, f"Quality: {start_align['percent_match']:.1f}%", (10, h - 30), 
               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
    cv2.putText(side_by_side, f"Quality: {end_align['percent_match']:.1f}%", (w + 10, h - 30), 
               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
    
    # Add improvement
    improvement = end_align['percent_match'] - start_align['percent_match']
    cv2.putText(side_by_side, f"Improvement: {improvement:+.1f}%", (w//2 - 80, h - 10), 
               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 0), 2)
    
    # Save comparison
    cv2.imwrite("alignment_animation/START_END_COMPARISON.png", side_by_side)

def create_animation_summary(frames, start_align, end_align):
    """Create a summary showing key frames from the animation"""
    
    # Select key frames (start, middle, end)
    num_frames = len(frames)
    key_frames = [
        frames[0],  # Start
        frames[num_frames // 2],  # Middle
        frames[-1]  # End
    ]
    
    # Create 1x3 grid
    if len(key_frames) >= 3:
        # Resize frames to same size
        target_size = (300, 200)
        resized_frames = []
        for frame in key_frames:
            resized = cv2.resize(frame, target_size)
            resized_frames.append(resized)
        
        # Create horizontal grid
        summary_grid = np.hstack(resized_frames)
        
        # Add title
        title_height = 60
        title_img = np.zeros((title_height, summary_grid.shape[1], 3), dtype=np.uint8)
        cv2.putText(title_img, "ALIGNMENT CORRECTION ANIMATION - KEY FRAMES", 
                   (50, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (255, 255, 255), 3)
        
        # Add labels
        labels = ["START (Misaligned)", "MIDDLE (Correcting)", "END (Perfect)"]
        label_y = summary_grid.shape[0] + 30
        for i, label in enumerate(labels):
            x_pos = i * target_size[0] + target_size[0]//2 - 80
            cv2.putText(summary_grid, label, (x_pos, label_y), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Combine title and grid
        final_summary = np.vstack([title_img, summary_grid])
        
        # Save summary
        cv2.imwrite("alignment_animation/ANIMATION_SUMMARY.png", final_summary)

if __name__ == "__main__":
    create_alignment_animation()
