#!/usr/bin/env python3
"""Unit test for bounding-box fusion in AdvancedAlignmentDetector."""

import unittest
from unittest import mock

import numpy as np
import cv2

from backend.alignment_algorithm import (
    AdvancedAlignmentDetector,
    AlignmentResult,
)


class BoundingBoxFusionTest(unittest.TestCase):
    """Ensure bounding-box metadata guides hybrid fusion toward low rotations."""

    def setUp(self):
        self.detector = AdvancedAlignmentDetector()
        # Create a simple rectangular template with strong edges.
        self.template_img = np.zeros((160, 160, 3), dtype=np.uint8)
        cv2.rectangle(self.template_img, (40, 50), (120, 110), (255, 255, 255), -1)
        added = self.detector.add_master_template("BOX", self.template_img)
        if not added:
            self.fail("Failed to add master template for bounding-box fusion test")
        self.master_template = self.detector.master_templates["BOX"]
        self.live_img = self.template_img.copy()
        self.bounding_info = {
            "template": self.master_template.metadata.get("bounding_box"),
            "live": self.detector._find_bounding_box(
                self.live_img,
                self.master_template.metadata.get("bounding_box"),
                "BOX",
            ),
        }
        if not self.bounding_info["live"]:
            self.fail("Bounding box detection failed on live image in test setup")

    def test_bounding_box_clamps_rotation(self):
        """Hybrid fusion should respect a high-confidence bounding-box angle."""
        processed = self.detector._preprocess_image(self.live_img)

        ecc_mock_result = AlignmentResult(
            success=True,
            percent_match=88.0,
            confidence=0.55,
            method_used="ecc_alignment",
            position_offset=(15.0, -12.0),
            rotation_offset=60.0,
            scale_factor=1.0,
            instructions={},
            keypoints_matched=0,
            processing_time=0.0,
            timestamp="mock",
        )

        tm_mock_result = AlignmentResult(
            success=True,
            percent_match=82.0,
            confidence=0.60,
            method_used="template_matching",
            position_offset=(-8.0, 6.0),
            rotation_offset=-55.0,
            scale_factor=1.04,
            instructions={},
            keypoints_matched=0,
            processing_time=0.0,
            timestamp="mock",
        )

        with mock.patch.object(self.detector, "_ecc_alignment", return_value=ecc_mock_result):
            with mock.patch.object(
                self.detector, "_template_matching_alignment", return_value=tm_mock_result
            ):
                result = self.detector._hybrid_alignment(
                    self.live_img,
                    processed,
                    self.master_template,
                    self.bounding_info,
                )

        self.assertIsNotNone(result, "Hybrid alignment returned None under mock conditions")
        live_box = self.bounding_info["live"]
        expected_angle = live_box["angle_delta"]
        self.assertAlmostEqual(result.rotation_offset, expected_angle, places=2)
        self.assertAlmostEqual(result.position_offset[0], live_box["translation"][0], places=2)
        self.assertAlmostEqual(result.position_offset[1], live_box["translation"][1], places=2)


if __name__ == "__main__":
    unittest.main()
