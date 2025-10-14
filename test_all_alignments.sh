#!/bin/bash

echo "=== ALIGNMENT ALGORITHM TEST RESULTS ==="
echo ""

echo "Test 1: Horizontal LEFT translation (img_left.png)"
python3 test_alignment_with_images.py --template img_master.png --image img_left.png --method hybrid 2>&1 | grep -E "(Rotation offset|Scale factor|moveCloser)"
echo ""

echo "Test 2: Horizontal RIGHT translation (img_right.png)"
python3 test_alignment_with_images.py --template img_master.png --image img_right.png --method hybrid 2>&1 | grep -E "(Rotation offset|Scale factor|moveCloser)"
echo ""

echo "Test 3: Vertical UP translation (img_up.png)"
python3 test_alignment_with_images.py --template img_master.png --image img_up.png --method hybrid 2>&1 | grep -E "(Rotation offset|Scale factor|moveCloser)"
echo ""

echo "Test 4: Vertical DOWN (img_down.png - contains rotation in image)"
python3 test_alignment_with_images.py --template img_master.png --image img_down.png --method hybrid 2>&1 | grep -E "(Rotation offset|Scale factor|moveCloser)"
echo ""

echo "Test 5: 90° CCW rotation (img_ccwRotate.png)"
python3 test_alignment_with_images.py --template img_master.png --image img_ccwRotate.png --method hybrid 2>&1 | grep -E "(Rotation offset|Scale factor|moveCloser)"
echo ""

echo "=== ALL TESTS COMPLETE ==="
