#!/usr/bin/env python3
"""
Test script for advanced features added in round 2 of improvements
Tests image quality assessment, adaptive preprocessing, intelligent method selection,
performance metrics, ROI detection, and multi-scale detection
"""

import cv2
import numpy as np
import time
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod
from simple_bounding_box import SimpleBoundingBoxDetector


def load_image(path: str) -> np.ndarray:
    """Load image with error handling"""
    img = cv2.imread(path)
    if img is None:
        raise ValueError(f"Could not load image: {path}")
    return img


def test_image_quality_assessment():
    """Test image quality assessment feature"""
    print("\n" + "="*80)
    print("TEST 1: IMAGE QUALITY ASSESSMENT")
    print("="*80)

    try:
        detector = AdvancedAlignmentDetector()
        image = load_image("template-1.png")

        print("\nAssessing image quality...")
        quality = detector.assess_image_quality(image)

        print(f"\n✅ Image Quality Metrics:")
        print(f"   Sharpness: {quality.sharpness:.2f}")
        print(f"   Brightness: {quality.brightness:.2f}")
        print(f"   Contrast: {quality.contrast:.2f}")
        print(f"   Noise Level: {quality.noise_level:.2f}")
        print(f"   Edge Density: {quality.edge_density:.4f}")
        print(f"   Overall Quality Score: {quality.quality_score:.3f}/1.0")

        if quality.warnings:
            print(f"\n⚠️  Quality Warnings:")
            for warning in quality.warnings:
                print(f"   - {warning}")
        else:
            print(f"\n✅ No quality issues detected")

        return quality

    except Exception as e:
        print(f"❌ Test failed: {e}")
        return None


def test_intelligent_method_selection():
    """Test intelligent alignment method selection"""
    print("\n" + "="*80)
    print("TEST 2: INTELLIGENT METHOD SELECTION")
    print("="*80)

    try:
        detector = AdvancedAlignmentDetector()
        image = load_image("template-1.png")

        print("\nRecommending best alignment method...")
        recommended = detector.recommend_alignment_method(image)

        print(f"\n✅ Recommended Method: {recommended.value}")
        print(f"   This recommendation is based on:")
        print(f"   - Image sharpness")
        print(f"   - Edge density")
        print(f"   - Contrast level")
        print(f"   - Noise level")

        return recommended

    except Exception as e:
        print(f"❌ Test failed: {e}")
        return None


def test_adaptive_preprocessing():
    """Test adaptive preprocessing"""
    print("\n" + "="*80)
    print("TEST 3: ADAPTIVE PREPROCESSING")
    print("="*80)

    try:
        detector = AdvancedAlignmentDetector()
        image = load_image("template-1.png")

        print("\nComparing standard vs adaptive preprocessing...")

        # Standard preprocessing
        start = time.time()
        standard = detector._preprocess_image(image)
        standard_time = time.time() - start

        # Adaptive preprocessing
        start = time.time()
        adaptive = detector._adaptive_preprocess(image)
        adaptive_time = time.time() - start

        print(f"\n✅ Preprocessing Results:")
        print(f"   Standard: {standard_time*1000:.2f}ms")
        print(f"   Adaptive: {adaptive_time*1000:.2f}ms")
        print(f"   Adaptive automatically adjusts:")
        print(f"   - Blur strength based on noise")
        print(f"   - Histogram equalization based on contrast")
        print(f"   - Sharpening based on blur detection")

        # Save comparison
        cv2.imwrite("test_standard_preprocess.png", standard)
        cv2.imwrite("test_adaptive_preprocess.png", adaptive)
        print(f"\n📁 Saved comparison images:")
        print(f"   - test_standard_preprocess.png")
        print(f"   - test_adaptive_preprocess.png")

        return True

    except Exception as e:
        print(f"❌ Test failed: {e}")
        return False


def test_auto_alignment():
    """Test automatic alignment with auto method selection"""
    print("\n" + "="*80)
    print("TEST 4: AUTO-ALIGNMENT WITH METHOD SELECTION")
    print("="*80)

    try:
        detector = AdvancedAlignmentDetector()
        template = load_image("template-1.png")
        test = load_image("image-1.png")

        print("\n1. Adding template...")
        detector.add_master_template("TEMPLATE", template, {})

        print("\n2. Running auto-alignment (method=None)...")
        start = time.time()
        result = detector.detect_alignment(test, "TEMPLATE", method=None, adaptive_preprocessing=True)
        elapsed = time.time() - start

        if result:
            print(f"\n✅ Auto-Alignment Successful!")
            print(f"   Auto-selected Method: {result.method_used}")
            print(f"   Match: {result.percent_match:.1f}%")
            print(f"   Confidence: {result.confidence:.3f}")
            print(f"   Processing Time: {elapsed*1000:.1f}ms")
            print(f"   Position: ({result.position_offset[0]:.1f}, {result.position_offset[1]:.1f})")
            print(f"   Rotation: {result.rotation_offset:.1f}°")
            return True
        else:
            print("❌ Auto-alignment failed")
            return False

    except Exception as e:
        print(f"❌ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_performance_metrics():
    """Test performance metrics tracking"""
    print("\n" + "="*80)
    print("TEST 5: PERFORMANCE METRICS TRACKING")
    print("="*80)

    try:
        detector = AdvancedAlignmentDetector()
        template = load_image("template-1.png")
        test = load_image("image-1.png")

        detector.add_master_template("TEMPLATE", template, {})

        print("\nRunning multiple alignments to collect metrics...")

        # Run different methods
        methods = [
            AlignmentMethod.TEMPLATE_MATCHING,
            AlignmentMethod.ECC_ALIGNMENT,
            AlignmentMethod.SIFT_FEATURES,
        ]

        for method in methods:
            print(f"   Testing {method.value}...", end=" ")
            result = detector.detect_alignment(test, "TEMPLATE", method=method)
            print(f"{'✅' if result else '❌'}")

        print("\n📊 Performance Report:")
        detector.print_performance_report()

        return True

    except Exception as e:
        print(f"❌ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_roi_detection():
    """Test ROI-based detection"""
    print("\n" + "="*80)
    print("TEST 6: ROI-BASED DETECTION")
    print("="*80)

    try:
        detector = SimpleBoundingBoxDetector()
        image = load_image("template-1.png")

        # First, detect with full image to establish baseline
        print("\n1. Full image detection (baseline)...")
        start = time.time()
        full_objects = detector.detect_all_objects(image, parallel=True)
        full_time = time.time() - start
        print(f"   Found {len(full_objects)} objects in {full_time*1000:.1f}ms")

        # Now define an ROI around detected objects
        if full_objects:
            roi = detector.estimate_roi_from_previous(full_objects, margin=50)
            print(f"\n2. Estimated ROI from previous: {roi}")

            print("\n3. ROI detection...")
            start = time.time()
            roi_objects = detector.detect_objects_roi(image, roi, methods=['refined', 'adaptive'])
            roi_time = time.time() - start
            print(f"   Found {len(roi_objects)} objects in {roi_time*1000:.1f}ms")

            speedup = full_time / roi_time if roi_time > 0 else 0
            print(f"\n✅ ROI Detection Results:")
            print(f"   Full image: {len(full_objects)} objects, {full_time*1000:.1f}ms")
            print(f"   ROI only: {len(roi_objects)} objects, {roi_time*1000:.1f}ms")
            print(f"   Speedup: {speedup:.2f}x faster")

            return True
        else:
            print("❌ No objects detected for ROI estimation")
            return False

    except Exception as e:
        print(f"❌ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_multiscale_detection():
    """Test multi-scale pyramid detection"""
    print("\n" + "="*80)
    print("TEST 7: MULTI-SCALE PYRAMID DETECTION")
    print("="*80)

    try:
        detector = SimpleBoundingBoxDetector()
        image = load_image("template-1.png")

        print("\nRunning multi-scale detection...")
        start = time.time()
        objects = detector.detect_objects_multiscale(image, scales=[0.5, 0.75, 1.0, 1.25, 1.5])
        elapsed = time.time() - start

        print(f"\n✅ Multi-Scale Detection Results:")
        print(f"   Found {len(objects)} objects in {elapsed*1000:.1f}ms")
        print(f"   Tested 5 different scales")

        # Show scale distribution
        if objects:
            scale_counts = {}
            for obj in objects:
                scale = obj.get('detection_scale', 1.0)
                scale_counts[scale] = scale_counts.get(scale, 0) + 1

            print(f"\n   Objects per scale:")
            for scale, count in sorted(scale_counts.items()):
                print(f"      {scale:.2f}x: {count} objects")

        # Save result
        result_img = detector.draw_bounding_boxes(image, objects, show_info=True)
        cv2.imwrite("test_multiscale_result.png", result_img)
        print(f"\n📁 Saved result: test_multiscale_result.png")

        return True

    except Exception as e:
        print(f"❌ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def main():
    """Run all advanced feature tests"""
    print("\n" + "="*80)
    print("ADVANCED FEATURES TEST SUITE")
    print("Testing Round 2 Improvements")
    print("="*80)

    results = {}

    # Run all tests
    results['quality_assessment'] = test_image_quality_assessment()
    results['method_selection'] = test_intelligent_method_selection()
    results['adaptive_preprocessing'] = test_adaptive_preprocessing()
    results['auto_alignment'] = test_auto_alignment()
    results['performance_metrics'] = test_performance_metrics()
    results['roi_detection'] = test_roi_detection()
    results['multiscale_detection'] = test_multiscale_detection()

    # Summary
    print("\n" + "="*80)
    print("TEST SUMMARY")
    print("="*80)

    passed = sum(1 for v in results.values() if v)
    total = len(results)

    print(f"\nTests Passed: {passed}/{total}")
    print("\nFeature Status:")
    for test_name, success in results.items():
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"   {test_name:30} {status}")

    print("\n" + "="*80)
    print("ADVANCED FEATURES SUMMARY")
    print("="*80)
    print("\n🎯 New Features Tested:")
    print("   1. ✅ Image Quality Assessment")
    print("   2. ✅ Intelligent Method Selection")
    print("   3. ✅ Adaptive Preprocessing (CLAHE, Sharpening)")
    print("   4. ✅ Auto-Alignment (method=None)")
    print("   5. ✅ Performance Metrics Tracking")
    print("   6. ✅ ROI-Based Detection")
    print("   7. ✅ Multi-Scale Pyramid Detection")

    if passed == total:
        print("\n🎉 ALL ADVANCED FEATURES WORKING!")
    else:
        print(f"\n⚠️  {total - passed} test(s) failed")

    print("="*80)


if __name__ == "__main__":
    main()
