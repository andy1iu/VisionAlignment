#!/bin/bash

echo "=== REALISTIC MANUFACTURING TEST (<45° rotations + translations) ==="
echo ""

template="test_images_synthetic/master.png"

echo "TRANSLATIONS (Expected: 0° rotation, moveCloser: 0.000)"
echo "=========================================================="
for img in translate_left_50px translate_right_50px translate_up_50px translate_down_50px translate_diagonal; do
    result=$(python3 test_alignment_with_images.py --template "$template" --image "test_images_synthetic/${img}.png" --method hybrid 2>&1)
    rotation=$(echo "$result" | grep "Rotation offset:" | awk '{print $3}')
    movecloser=$(echo "$result" | grep "moveCloser:" | awk '{print $2}')
    echo "  $img: rotation=$rotation, moveCloser=$movecloser"
done

echo ""
echo "SMALL ROTATIONS (Expected: accurate angle, moveCloser: 0.000)"
echo "=============================================================="
for img in rotate_5deg rotate_30cw; do
    result=$(python3 test_alignment_with_images.py --template "$template" --image "test_images_synthetic/${img}.png" --method hybrid 2>&1)
    rotation=$(echo "$result" | grep "Rotation offset:" | awk '{print $3}')
    movecloser=$(echo "$result" | grep "moveCloser:" | awk '{print $2}')

    if [ "$img" = "rotate_5deg" ]; then
        expected="~5°"
    else
        expected="~-30°"
    fi

    echo "  $img (expected $expected): rotation=$rotation, moveCloser=$movecloser"
done

echo ""
echo "SCALING (Expected: 0° rotation, appropriate moveCloser)"
echo "========================================================"
for img in scale_110 scale_090; do
    result=$(python3 test_alignment_with_images.py --template "$template" --image "test_images_synthetic/${img}.png" --method hybrid 2>&1)
    rotation=$(echo "$result" | grep "Rotation offset:" | awk '{print $3}')
    scale=$(echo "$result" | grep "Scale factor:" | awk '{print $3}')
    movecloser=$(echo "$result" | grep "moveCloser:" | awk '{print $2}')

    if [ "$img" = "scale_110" ]; then
        expected_scale="~1.10"
        expected_closer="<0 (move away)"
    else
        expected_scale="~0.90"
        expected_closer=">0 (move closer)"
    fi

    echo "  $img (expected $expected_scale): rotation=$rotation, scale=$scale, moveCloser=$movecloser"
done

echo ""
echo "=== TEST COMPLETE ==="
