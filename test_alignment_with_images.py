#!/usr/bin/env python3
"""
Test the alignment algorithm using two images on disk.

Example:
    python3 test_alignment_with_images.py \
        --template path/to/template.jpg \
        --image path/to/live_frame.png \
        --method hybrid
"""

import argparse
import sys
import time
from pathlib import Path
import logging

import cv2
from backend.alignment_algorithm import AdvancedAlignmentDetector, AlignmentMethod

# Enable logging
logging.basicConfig(level=logging.INFO, format='%(levelname)s: %(message)s')


METHOD_CHOICES = {m.value: m for m in AlignmentMethod}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the AdvancedAlignmentDetector on two images."
    )
    parser.add_argument(
        "--template",
        required=True,
        type=Path,
        help="Path to the master template image (reference).",
    )
    parser.add_argument(
        "--image",
        required=True,
        type=Path,
        help="Path to the image you want to align against the template.",
    )
    parser.add_argument(
        "--method",
        default=AlignmentMethod.HYBRID.value,
        choices=sorted(METHOD_CHOICES.keys()),
        help="Alignment method to use (default: hybrid).",
    )
    parser.add_argument(
        "--template-id",
        default="CLI_TEMPLATE",
        help="Identifier used when registering the template.",
    )
    return parser.parse_args()


def load_image(path: Path) -> "cv2.Mat":
    if not path.exists():
        raise FileNotFoundError(f"Image not found: {path}")
    image = cv2.imread(str(path))
    if image is None:
        raise ValueError(f"OpenCV could not read image: {path}")
    return image


def main():
    args = parse_args()

    print("=== Alignment CLI Test ===")
    print(f"Template: {args.template}")
    print(f"Image:    {args.image}")
    print(f"Method:   {args.method}")

    template_img = load_image(args.template)
    target_img = load_image(args.image)

    detector = AdvancedAlignmentDetector()

    print("\nAdding template...")
    if not detector.add_master_template(args.template_id, template_img, {"source": str(args.template)}):
        print("Failed to add template; aborting.")
        sys.exit(1)

    method = METHOD_CHOICES[args.method]

    print("Running detection...")
    start = time.time()
    result = detector.detect_alignment(target_img, args.template_id, method)
    elapsed = time.time() - start

    if not result:
        print("Alignment failed: detector returned None.")
        sys.exit(2)

    print("\n=== Alignment Result ===")
    print(f"Success:           {result.success}")
    print(f"Percent match:     {result.percent_match:.2f}%")
    print(f"Confidence:        {result.confidence:.3f}")
    print(f"Keypoints matched: {result.keypoints_matched}")
    print(f"Processing time:   {result.processing_time:.3f}s (OpenCV ticks)")
    print(f"Wall time:         {elapsed:.3f}s")
    print(f"Position offset:   x={result.position_offset[0]:.2f}px, y={result.position_offset[1]:.2f}px")
    print(f"Rotation offset:   {result.rotation_offset:.2f}°")
    print(f"Scale factor:      {result.scale_factor:.3f}")

    print("\n=== Movement Instructions ===")
    for instruction, value in result.instructions.items():
        print(f"{instruction:>12}: {value:8.3f}")

    print("\nDone.")


if __name__ == "__main__":
    main()
