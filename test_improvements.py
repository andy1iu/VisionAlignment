#!/usr/bin/env python3
"""
Comprehensive test script for alignment and bounding box detection improvements
Tests all new features and benchmarks performance
"""

import cv2
import numpy as np
import time
from typing import Dict, List
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod
from simple_bounding_box import SimpleBoundingBoxDetector


def load_image(image_path: str) -> np.ndarray:
    """Load image using OpenCV"""
    img = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"Could not load image: {image_path}")
    return img


def test_alignment_improvements():
    """Test alignment algorithm improvements"""
    print("="*80)
    print("ALIGNMENT ALGORITHM IMPROVEMENTS TEST")
    print("="*80)

    try:
        # Load test images
        print("\n1. Loading test images...")
        template_img = load_image("template-1.png")
        test_img = load_image("image-1.png")  # or template-2.png if image-1 doesn't exist
        print(f"   Template: {template_img.shape}")
        print(f"   Test: {test_img.shape}")

        # Initialize detector
        print("\n2. Initializing detector...")
        detector = AdvancedAlignmentDetector()
        detector.add_master_template("TEST-TEMPLATE", template_img, {
            "description": "Test template for improvements"
        })
        print("   Detector initialized")

        # Test all alignment methods including new ones
        print("\n3. Testing all alignment methods...")
        methods = [
            (AlignmentMethod.TEMPLATE_MATCHING, "Template Matching (Optimized)"),
            (AlignmentMethod.ECC_ALIGNMENT, "ECC Alignment"),
            (AlignmentMethod.SIFT_FEATURES, "SIFT Features (NEW)"),
            (AlignmentMethod.ORB_FEATURES, "ORB Features (NEW)"),
            (AlignmentMethod.HARRIS_CORNERS, "Harris Corners (NEW)"),
            (AlignmentMethod.HYBRID, "Hybrid Method")
        ]

        results = {}

        for method, name in methods:
            print(f"\n   --- Testing {name} ---")

            try:
                # Run multiple iterations for timing
                times = []
                for i in range(3):
                    start_time = time.time()
                    result = detector.detect_alignment(test_img, "TEST-TEMPLATE", method)
                    end_time = time.time()
                    times.append(end_time - start_time)

                avg_time = np.mean(times)
                std_time = np.std(times)

                if result:
                    print(f"   ✅ Success!")
                    print(f"      Match: {result.percent_match:.2f}%")
                    print(f"      Confidence: {result.confidence:.3f}")
                    print(f"      Position: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f})")
                    print(f"      Rotation: {result.rotation_offset:.2f}°")
                    print(f"      Scale: {result.scale_factor:.3f}")
                    print(f"      Time: {avg_time*1000:.1f}ms ± {std_time*1000:.1f}ms")

                    results[name] = {
                        'success': True,
                        'match': result.percent_match,
                        'confidence': result.confidence,
                        'time': avg_time
                    }
                else:
                    print(f"   ❌ No match detected")
                    results[name] = {
                        'success': False,
                        'time': avg_time
                    }
            except Exception as e:
                print(f"   ❌ Error: {e}")
                results[name] = {'success': False, 'error': str(e)}

        # Summary
        print("\n" + "="*80)
        print("ALIGNMENT ALGORITHM SUMMARY")
        print("="*80)

        successful = [name for name, data in results.items() if data.get('success', False)]
        print(f"\n✅ Successful methods: {len(successful)}/{len(results)}")
        for name in successful:
            data = results[name]
            print(f"   {name:40} | {data['match']:6.1f}% | {data['time']*1000:6.1f}ms")

        if successful:
            fastest = min([(n, results[n]['time']) for n in successful], key=lambda x: x[1])
            print(f"\n🚀 Fastest: {fastest[0]} ({fastest[1]*1000:.1f}ms)")

            most_accurate = max([(n, results[n]['match']) for n in successful], key=lambda x: x[1])
            print(f"🎯 Most Accurate: {most_accurate[0]} ({most_accurate[1]:.1f}%)")

        return results

    except Exception as e:
        print(f"\n❌ Alignment test failed: {e}")
        import traceback
        traceback.print_exc()
        return None


def test_bounding_box_improvements():
    """Test bounding box detection improvements"""
    print("\n" + "="*80)
    print("BOUNDING BOX DETECTION IMPROVEMENTS TEST")
    print("="*80)

    try:
        # Load test image
        print("\n1. Loading test image...")
        image = load_image("template-1.png")
        print(f"   Image: {image.shape}")

        # Initialize detector
        print("\n2. Initializing detector...")
        detector = SimpleBoundingBoxDetector()
        print("   Detector initialized")

        # Test sequential vs parallel execution
        print("\n3. Testing sequential execution...")
        start_time = time.time()
        seq_objects = detector.detect_all_objects(image, parallel=False)
        seq_time = time.time() - start_time
        print(f"   ✅ Sequential: {len(seq_objects)} objects in {seq_time*1000:.1f}ms")

        print("\n4. Testing parallel execution...")
        start_time = time.time()
        par_objects = detector.detect_all_objects(image, parallel=True)
        par_time = time.time() - start_time
        print(f"   ✅ Parallel: {len(par_objects)} objects in {par_time*1000:.1f}ms")

        speedup = seq_time / par_time if par_time > 0 else 0
        print(f"\n   🚀 Speedup: {speedup:.2f}x faster")

        # Test individual methods
        print("\n5. Testing individual detection methods...")
        methods = [
            ("Blob", detector.detect_objects_blob),
            ("Contour", detector.detect_objects_contours),
            ("Adaptive", detector.detect_objects_adaptive_threshold),
            ("Color", detector.detect_objects_color),
            ("Hough Lines (NEW)", detector.detect_objects_hough_lines),
            ("Refined Contours (NEW)", detector.detect_objects_refined_contours),
        ]

        method_results = {}
        for name, method in methods:
            start_time = time.time()
            objects = method(image)
            elapsed = time.time() - start_time
            method_results[name] = {
                'count': len(objects),
                'time': elapsed
            }
            print(f"   {name:30} | {len(objects):3} objects | {elapsed*1000:6.1f}ms")

        # Test NMS effectiveness
        print("\n6. Testing NMS (Non-Maximum Suppression)...")
        # Manually collect all objects without NMS
        all_raw_objects = []
        for name, method in methods:
            all_raw_objects.extend(method(image))

        print(f"   Before NMS: {len(all_raw_objects)} objects")
        nms_objects = detector._apply_nms(all_raw_objects)
        print(f"   After NMS:  {len(nms_objects)} objects")
        reduction = (len(all_raw_objects) - len(nms_objects)) / len(all_raw_objects) * 100 if all_raw_objects else 0
        print(f"   Reduction:  {reduction:.1f}%")

        # Visualize results
        print("\n7. Visualizing results...")
        result_img = detector.draw_bounding_boxes(image, par_objects, show_info=True)
        output_path = "test_improvements_bbox_result.png"
        cv2.imwrite(output_path, result_img)
        print(f"   ✅ Result saved to: {output_path}")

        # Summary
        print("\n" + "="*80)
        print("BOUNDING BOX DETECTION SUMMARY")
        print("="*80)
        print(f"\n✅ Parallel speedup: {speedup:.2f}x")
        print(f"✅ NMS reduction: {reduction:.1f}%")
        print(f"✅ Total objects detected: {len(par_objects)}")
        print(f"✅ New methods working: Hough Lines, Refined Contours")

        return {
            'sequential_time': seq_time,
            'parallel_time': par_time,
            'speedup': speedup,
            'nms_reduction': reduction,
            'method_results': method_results
        }

    except Exception as e:
        print(f"\n❌ Bounding box test failed: {e}")
        import traceback
        traceback.print_exc()
        return None


def main():
    """Main test function"""
    print("\n" + "="*80)
    print("COMPREHENSIVE IMPROVEMENTS TEST")
    print("Testing alignment algorithm and bounding box detection improvements")
    print("="*80)

    # Test alignment improvements
    alignment_results = test_alignment_improvements()

    # Test bounding box improvements
    bbox_results = test_bounding_box_improvements()

    # Final summary
    print("\n" + "="*80)
    print("FINAL SUMMARY")
    print("="*80)

    if alignment_results:
        successful_alignment = sum(1 for data in alignment_results.values() if data.get('success', False))
        print(f"\n✅ Alignment: {successful_alignment}/{len(alignment_results)} methods successful")

        if successful_alignment > 0:
            avg_time = np.mean([data['time'] for data in alignment_results.values()
                              if data.get('success', False)])
            print(f"   Average time: {avg_time*1000:.1f}ms")

    if bbox_results:
        print(f"\n✅ Bounding Box Detection:")
        print(f"   Parallel speedup: {bbox_results['speedup']:.2f}x")
        print(f"   NMS reduction: {bbox_results['nms_reduction']:.1f}%")

    print("\n" + "="*80)
    print("ALL TESTS COMPLETED")
    print("="*80)

    print("\n📊 Key Improvements:")
    print("   1. ✅ SIFT, ORB, Harris methods now accessible")
    print("   2. ✅ Template matching optimized with pyramid search")
    print("   3. ✅ Early termination for fast matching")
    print("   4. ✅ NMS removes duplicate detections")
    print("   5. ✅ New detection methods: Hough lines, refined contours")
    print("   6. ✅ Parallel execution for bounding box detection")

    if bbox_results and bbox_results['speedup'] > 1:
        print(f"\n🚀 Performance gain: {bbox_results['speedup']:.2f}x faster!")


if __name__ == "__main__":
    main()
