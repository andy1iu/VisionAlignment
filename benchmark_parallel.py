#!/usr/bin/env python3
"""
Benchmark script to compare parallel vs sequential processing
"""

import cv2
import numpy as np
import time
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

def load_image(image_path):
    """Load image using OpenCV"""
    img = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"Could not load image: {image_path}")
    return img

def benchmark_alignment(detector, image, template_id, method, iterations=5):
    """Benchmark alignment detection performance"""
    times = []
    
    for i in range(iterations):
        start_time = time.time()
        result = detector.detect_alignment(image, template_id, method)
        end_time = time.time()
        
        if result:
            times.append(end_time - start_time)
        else:
            print(f"  Iteration {i+1}: No alignment detected")
    
    if times:
        avg_time = np.mean(times)
        std_time = np.std(times)
        return avg_time, std_time, len(times)
    else:
        return None, None, 0

def main():
    print("=== Parallel Processing Benchmark ===")
    
    # Load images
    print("\n1. Loading images...")
    master_image = load_image("template-1.png")
    current_image = load_image("template-2.png")
    print(f"✅ Images loaded: {master_image.shape} -> {current_image.shape}")
    
    # Test with parallel processing enabled
    print("\n2. Testing with parallel processing ENABLED...")
    detector_parallel = AdvancedAlignmentDetector()
    detector_parallel.config["parallel"]["enabled"] = True
    detector_parallel.config["parallel"]["max_workers"] = 4
    
    detector_parallel.add_master_template("TEMPLATE-1", master_image, {
        "description": "Master template for benchmark",
        "created_at": "2024-01-01T00:00:00Z"
    })
    
    # Test with parallel processing disabled
    print("\n3. Testing with parallel processing DISABLED...")
    detector_sequential = AdvancedAlignmentDetector()
    detector_sequential.config["parallel"]["enabled"] = False
    
    detector_sequential.add_master_template("TEMPLATE-1", master_image, {
        "description": "Master template for benchmark",
        "created_at": "2024-01-01T00:00:00Z"
    })
    
    # Benchmark different methods
    methods = [
        (AlignmentMethod.TEMPLATE_MATCHING, "Template Matching"),
        (AlignmentMethod.HYBRID, "Hybrid (All Methods)")
    ]
    
    print("\n4. Running benchmarks (5 iterations each)...")
    
    for method, name in methods:
        print(f"\n--- {name} ---")
        
        # Parallel processing
        print("  Parallel processing:")
        parallel_time, parallel_std, parallel_count = benchmark_alignment(
            detector_parallel, current_image, "TEMPLATE-1", method
        )
        
        # Sequential processing
        print("  Sequential processing:")
        sequential_time, sequential_std, sequential_count = benchmark_alignment(
            detector_sequential, current_image, "TEMPLATE-1", method
        )
        
        if parallel_time and sequential_time:
            speedup = sequential_time / parallel_time
            print(f"\n  Results:")
            print(f"    Parallel:   {parallel_time:.2f}ms ± {parallel_std:.2f}ms ({parallel_count} successful)")
            print(f"    Sequential: {sequential_time:.2f}ms ± {sequential_std:.2f}ms ({sequential_count} successful)")
            print(f"    Speedup:    {speedup:.2f}x faster with parallel processing")
        else:
            print(f"  Failed to get reliable measurements")

if __name__ == "__main__":
    main()
