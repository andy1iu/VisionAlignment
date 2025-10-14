#!/bin/bash

echo "=== COMPREHENSIVE TEST - ALL IMAGES ==="
echo ""

for img in img_left.png img_right.png img_up.png img_down.png img_down2.png img_ccwRotate.png img_cwRotate.png img_180.png img_slightRot.png; do
  echo "Testing: $img"
  result=$(python3 test_alignment_with_images.py --template img_master.png --image "$img" --method hybrid 2>&1)
  rotation=$(echo "$result" | grep "Rotation offset:" | awk '{print $3}')
  movecloser=$(echo "$result" | grep "moveCloser:" | awk '{print $2}')
  echo "  Rotation: $rotation  |  moveCloser: $movecloser"
  echo ""
done

echo "=== TEST COMPLETE ==="
