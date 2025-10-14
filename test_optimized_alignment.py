#!/usr/bin/env python3
"""
Test script for optimized alignment algorithm
Benchmarks performance improvements and accuracy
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

def benchmark_alignment_methods():
    """Benchmark different alignment methods"""
    print("=== Optimized Alignment Algorithm Benchmark ===")
    
    try:
        # Load test images
        print("\n1. Loading test images...")
        template_img = load_image("template-1.png")
        test_img = load_image("template-2.png")
        print(f"✅ Template image: {template_img.shape}")
        print(f"✅ Test image: {test_img.shape}")
        
        # Initialize detector with optimized config
        print("\n2. Initializing optimized alignment detector...")
        detector = AdvancedAlignmentDetector()
        
        # Add template
        print("\n3. Adding master template...")
        detector.add_master_template("TEMPLATE-1", template_img, {
            "description": "Optimized test template",
            "created_at": "2024-01-01T00:00:00Z"
        })
        print("✅ Master template added successfully")
        
        # Test different alignment methods
        methods = [
            (AlignmentMethod.TEMPLATE_MATCHING, "Template Matching"),
            (AlignmentMethod.SIFT_FEATURES, "SIFT Features"),
            (AlignmentMethod.ORB_FEATURES, "ORB Features"),
            (AlignmentMethod.HARRIS_CORNERS, "Harris Corners"),
            (AlignmentMethod.HYBRID, "Hybrid (All Methods)")
        ]
        
        print("\n4. Testing alignment methods...")
        results = {}
        
        for method, name in methods:
            print(f"\n--- Testing {name} ---")
            
            # Run multiple iterations for accurate timing
            times = []
            for i in range(3):
                start_time = time.time()
                result = detector.detect_alignment(test_img, "TEMPLATE-1", method)
                end_time = time.time()
                times.append(end_time - start_time)
            
            avg_time = np.mean(times)
            std_time = np.std(times)
            
            if result:
                print(f"✅ {name}:")
                print(f"   Match: {result.percent_match:.2f}%")
                print(f"   Confidence: {result.confidence:.3f}")
                print(f"   Position offset: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f})")
                print(f"   Rotation offset: {result.rotation_offset:.2f}°")
                print(f"   Scale factor: {result.scale_factor:.3f}")
                print(f"   Keypoints matched: {result.keypoints_matched}")
                print(f"   Processing time: {avg_time*1000:.1f}ms ± {std_time*1000:.1f}ms")
                
                results[name] = {
                    'match': result.percent_match,
                    'confidence': result.confidence,
                    'time': avg_time,
                    'success': result.success
                }
            else:
                print(f"❌ {name}: No match detected")
                results[name] = {
                    'match': 0,
                    'confidence': 0,
                    'time': avg_time,
                    'success': False
                }
        
        # Summary
        print("\n" + "="*60)
        print("BENCHMARK SUMMARY")
        print("="*60)
        
        successful_methods = [name for name, data in results.items() if data['success']]
        if successful_methods:
            print(f"✅ Successful methods: {', '.join(successful_methods)}")
            
            # Find fastest successful method
            fastest = min([(name, data['time']) for name, data in results.items() if data['success']], 
                         key=lambda x: x[1])
            print(f"🚀 Fastest method: {fastest[0]} ({fastest[1]*1000:.1f}ms)")
            
            # Find most accurate method
            most_accurate = max([(name, data['match']) for name, data in results.items() if data['success']], 
                               key=lambda x: x[1])
            print(f"🎯 Most accurate method: {most_accurate[0]} ({most_accurate[1]:.1f}% match)")
            
            # Find most confident method
            most_confident = max([(name, data['confidence']) for name, data in results.items() if data['success']], 
                                key=lambda x: x[1])
            print(f"🔍 Most confident method: {most_confident[0]} ({most_confident[1]:.3f} confidence)")
        else:
            print("❌ No methods succeeded")
        
        # Performance comparison
        print(f"\n📊 Performance comparison:")
        for name, data in results.items():
            status = "✅" if data['success'] else "❌"
            print(f"   {status} {name:20} | {data['match']:6.1f}% | {data['confidence']:6.3f} | {data['time']*1000:6.1f}ms")
        
        return results
        
    except Exception as e:
        print(f"❌ Error during benchmarking: {e}")
        import traceback
        traceback.print_exc()
        return None

def test_optimization_features():
    """Test specific optimization features"""
    print("\n" + "="*60)
    print("TESTING OPTIMIZATION FEATURES")
    print("="*60)
    
    try:
        # Load images
        template_img = load_image("template-1.png")
        test_img = load_image("template-2.png")
        
        # Test with different configurations
        configs = [
            ("Default Optimized", {}),
            ("Speed Focused", {
                "template_matching": {
                    "scale_steps": 2,
                    "rotation_steps": 15,
                    "pyramid_levels": 1
                },
                "sift": {
                    "max_features": 200,
                    "min_match_count": 5,
                    "contrast_threshold": 0.06,
                    "edge_threshold": 15
                },
                "parallel": {
                    "max_workers": 8
                }
            }),
            ("Accuracy Focused", {
                "template_matching": {
                    "scale_steps": 5,
                    "rotation_steps": 60,
                    "pyramid_levels": 3
                },
                "sift": {
                    "max_features": 1000,
                    "min_match_count": 15
                }
            })
        ]
        
        for config_name, config in configs:
            print(f"\n--- Testing {config_name} Configuration ---")
            
            detector = AdvancedAlignmentDetector(config)
            detector.add_master_template("TEMPLATE-1", template_img, {})
            
            # Test hybrid method
            start_time = time.time()
            result = detector.detect_alignment(test_img, "TEMPLATE-1", AlignmentMethod.HYBRID)
            end_time = time.time()
            
            if result:
                print(f"✅ {config_name}:")
                print(f"   Match: {result.percent_match:.2f}%")
                print(f"   Time: {(end_time - start_time)*1000:.1f}ms")
                print(f"   Method used: {result.method_used}")
            else:
                print(f"❌ {config_name}: No match detected")
        
    except Exception as e:
        print(f"❌ Error testing optimization features: {e}")

def main():
    """Main test function"""
    print("🚀 Starting Optimized Alignment Algorithm Tests")
    
    # Run benchmark
    results = benchmark_alignment_methods()
    
    # Test optimization features
    test_optimization_features()
    
    print("\n" + "="*60)
    print("TEST COMPLETED")
    print("="*60)
    
    if results:
        successful_count = sum(1 for data in results.values() if data['success'])
        total_count = len(results)
        print(f"✅ Success rate: {successful_count}/{total_count} methods")
        
        if successful_count > 0:
            avg_time = np.mean([data['time'] for data in results.values() if data['success']])
            print(f"⚡ Average processing time: {avg_time*1000:.1f}ms")
            
            avg_match = np.mean([data['match'] for data in results.values() if data['success']])
            print(f"🎯 Average match accuracy: {avg_match:.1f}%")

if __name__ == "__main__":
    main()
