#!/usr/bin/env python3
"""Generate alignment transition animations between image-1.png and image-2.png.

Outputs
-------
- alignment_nvs.gif  : transition from image-1.png to image-2.png with interpolated translation
- alignment_micro.gif: subtle oscillation using image-1.png
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Tuple, List

from PIL import Image, ImageOps, ImageChops, ImageDraw

INPUT_A = Path('image-1.png')
INPUT_B = Path('image-2.png')
OUTPUT_NVS = Path('alignment_nvs.gif')
OUTPUT_MICRO = Path('alignment_micro.gif')
FRAME_RATE = 20
NVS_FRAMES = 60
MICRO_FRAMES = 45


def load_images() -> Tuple[Image.Image, Image.Image]:
    if not INPUT_A.exists() or not INPUT_B.exists():
        raise FileNotFoundError('Expected image-1.png and image-2.png in repository root.')

    img_a = Image.open(INPUT_A).convert('RGB')
    img_b = Image.open(INPUT_B).convert('RGB')

    if img_a.size != img_b.size:
        img_b = img_b.resize(img_a.size, Image.BICUBIC)

    return img_a, img_b


def weighted_centroid(image: Image.Image) -> Tuple[float, float]:
    gray = ImageOps.grayscale(image)
    pixels = gray.load()
    width, height = gray.size
    total = 0.0
    sum_x = 0.0
    sum_y = 0.0

    for y in range(height):
        for x in range(width):
            val = pixels[x, y]
            total += val
            sum_x += x * val
            sum_y += y * val

    if total == 0:
        return width / 2.0, height / 2.0
    return sum_x / total, sum_y / total


def estimate_translation(img_a: Image.Image, img_b: Image.Image) -> Tuple[float, float]:
    """Compute approximate translation between two images using centroid of edges."""
    edge_a = ImageOps.autocontrast(ImageChops.difference(img_a, ImageChops.offset(img_a, 1, 1)))
    edge_b = ImageOps.autocontrast(ImageChops.difference(img_b, ImageChops.offset(img_b, 1, 1)))

    cx_a, cy_a = weighted_centroid(edge_a)
    cx_b, cy_b = weighted_centroid(edge_b)

    return cx_b - cx_a, cy_b - cy_a


def interpolate_translation(dx: float, dy: float, t: float) -> Tuple[float, float]:
    return dx * t, dy * t


def translate_image(img: Image.Image, shift_x: float, shift_y: float) -> Image.Image:
    # PIL affine expects coefficients mapping output -> input coordinates
    data = (1, 0, -shift_x, 0, 1, -shift_y)
    return img.transform(img.size, Image.AFFINE, data, resample=Image.BICUBIC)


def build_nvs_frames(img_a: Image.Image, img_b: Image.Image) -> List[Image.Image]:
    dx, dy = estimate_translation(img_a, img_b)
    frames: List[Image.Image] = []
    width, height = img_a.size

    for i in range(NVS_FRAMES):
        t = i / (NVS_FRAMES - 1)
        shift_x, shift_y = interpolate_translation(dx, dy, t)
        warped = translate_image(img_a, shift_x, shift_y)
        blended = Image.blend(warped, img_b, t)

        frame = blended.copy()
        draw = ImageDraw.Draw(frame)
        draw.rectangle([(0, height - 60), (240, height)], fill=(0, 0, 0, 160))
        draw.text((10, height - 55), f't = {t:.2f}', fill=(255, 255, 255))
        draw.text((10, height - 35), f'shift=({shift_x:.1f}, {shift_y:.1f})px', fill=(255, 255, 255))
        frames.append(frame)

    return frames


def build_micro_frames(img: Image.Image) -> List[Image.Image]:
    frames: List[Image.Image] = []
    width, height = img.size

    for i in range(MICRO_FRAMES):
        phase = i / MICRO_FRAMES
        angle = math.sin(2 * math.pi * phase) * 4.0
        scale = 1.0 + math.sin(2 * math.pi * phase + math.pi / 3) * 0.015
        tx = math.sin(2 * math.pi * phase) * 8
        ty = math.cos(2 * math.pi * phase) * 5

        rad = math.radians(angle)
        cos_a = math.cos(rad) * scale
        sin_a = math.sin(rad) * scale
        matrix = (
            cos_a,
            -sin_a,
            -tx * cos_a + ty * sin_a + tx,
            sin_a,
            cos_a,
            -tx * sin_a - ty * cos_a + ty,
        )

        transformed = img.transform(img.size, Image.AFFINE, matrix, resample=Image.BICUBIC)
        frame = transformed.copy()
        draw = ImageDraw.Draw(frame)
        draw.rectangle([(0, 0), (200, 70)], fill=(0, 0, 0, 160))
        draw.text((10, 10), f'rot {angle:.2f}°', fill=(255, 255, 255))
        draw.text((10, 30), f'scale {scale:.3f}', fill=(255, 255, 255))
        draw.text((10, 50), f'shift ({tx:.1f}, {ty:.1f})', fill=(255, 255, 255))
        frames.append(frame)

    return frames


def save_gif(frames: List[Image.Image], output: Path):
    if not frames:
        raise ValueError('No frames to save!')
    duration = int(1000 / FRAME_RATE)
    frames[0].save(
        output,
        save_all=True,
        append_images=frames[1:],
        duration=duration,
        loop=0
    )


def main():
    img_a, img_b = load_images()
    nvs_frames = build_nvs_frames(img_a, img_b)
    save_gif(nvs_frames, OUTPUT_NVS)
    print(f'✅ Saved novel view synthesis GIF to {OUTPUT_NVS}')

    micro_frames = build_micro_frames(img_a)
    save_gif(micro_frames, OUTPUT_MICRO)
    print(f'✅ Saved micro transformation GIF to {OUTPUT_MICRO}')


if __name__ == '__main__':
    main()
