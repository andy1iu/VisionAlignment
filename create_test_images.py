#!/usr/bin/env python3
"""
Create synthetic test images with known transformations for testing alignment algorithm.
"""

import cv2
import numpy as np
from pathlib import Path


def create_asymmetric_pattern(width=720, height=540):
    """Create an asymmetric pattern that's easy to detect rotation/translation"""
    img = np.ones((height, width, 3), dtype=np.uint8) * 255

    # Draw a large arrow pointing right (clear direction)
    arrow_points = np.array([
        [200, 200],
        [400, 200],
        [400, 150],
        [500, 270],
        [400, 390],
        [400, 340],
        [200, 340]
    ], dtype=np.int32)

    cv2.fillPoly(img, [arrow_points], (50, 50, 200))

    # Add text with clear orientation
    cv2.putText(img, "TOP", (300, 100), cv2.FONT_HERSHEY_SIMPLEX, 2, (0, 0, 0), 3)
    cv2.putText(img, "ALIGN", (280, 450), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (100, 100, 100), 2)

    # Add corner markers to detect rotation
    cv2.circle(img, (50, 50), 20, (255, 0, 0), -1)  # Blue - top left
    cv2.circle(img, (width-50, 50), 20, (0, 255, 0), -1)  # Green - top right
    cv2.circle(img, (50, height-50), 20, (0, 0, 255), -1)  # Red - bottom left

    return img


def translate_image(img, dx, dy):
    """Translate image by dx, dy pixels"""
    M = np.float32([[1, 0, dx], [0, 1, dy]])
    return cv2.warpAffine(img, M, (img.shape[1], img.shape[0]),
                          borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))


def rotate_image(img, angle_deg):
    """Rotate image by angle_deg degrees"""
    h, w = img.shape[:2]
    center = (w // 2, h // 2)
    M = cv2.getRotationMatrix2D(center, angle_deg, 1.0)
    return cv2.warpAffine(img, M, (w, h),
                          borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))


def scale_image(img, factor):
    """Scale image by factor"""
    h, w = img.shape[:2]
    new_h, new_w = int(h * factor), int(w * factor)
    scaled = cv2.resize(img, (new_w, new_h))

    # Place in center of original size canvas
    result = np.ones((h, w, 3), dtype=np.uint8) * 255
    y_offset = (h - new_h) // 2
    x_offset = (w - new_w) // 2

    if factor > 1.0:
        # Crop if scaled larger
        crop_y = (new_h - h) // 2
        crop_x = (new_w - w) // 2
        result = scaled[crop_y:crop_y+h, crop_x:crop_x+w]
    else:
        # Paste if scaled smaller
        result[y_offset:y_offset+new_h, x_offset:x_offset+new_w] = scaled

    return result


def main():
    output_dir = Path("test_images_synthetic")
    output_dir.mkdir(exist_ok=True)

    print("Creating synthetic test images...")

    # Create master pattern
    master = create_asymmetric_pattern()
    cv2.imwrite(str(output_dir / "master.png"), master)
    print(f"✓ Created master.png")

    # Pure translations
    test_cases = {
        "translate_left_50px": translate_image(master, -50, 0),
        "translate_right_50px": translate_image(master, 50, 0),
        "translate_up_50px": translate_image(master, 0, -50),
        "translate_down_50px": translate_image(master, 0, 50),
        "translate_diagonal": translate_image(master, 30, -40),

        # Pure rotations
        "rotate_90ccw": rotate_image(master, 90),
        "rotate_90cw": rotate_image(master, -90),
        "rotate_180": rotate_image(master, 180),
        "rotate_45ccw": rotate_image(master, 45),
        "rotate_30cw": rotate_image(master, -30),
        "rotate_5deg": rotate_image(master, 5),

        # Pure scaling
        "scale_110": scale_image(master, 1.10),
        "scale_090": scale_image(master, 0.90),

        # Combined transformations
        "rotate_90_and_translate": translate_image(rotate_image(master, 90), 30, -20),
        "rotate_45_and_scale": scale_image(rotate_image(master, 45), 1.1),
    }

    for name, img in test_cases.items():
        cv2.imwrite(str(output_dir / f"{name}.png"), img)
        print(f"✓ Created {name}.png")

    print(f"\n✅ Created {len(test_cases) + 1} synthetic test images in {output_dir}/")
    print("\nTest with:")
    print(f"  python3 test_alignment_with_images.py --template {output_dir}/master.png --image {output_dir}/rotate_90ccw.png --method hybrid")


if __name__ == "__main__":
    main()
