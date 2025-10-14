#!/bin/bash

echo "=== SYNTHETIC TEST IMAGES (KNOWN GROUND TRUTH) ==="
echo ""

template="test_images_synthetic/master.png"

declare -A expected=(
    ["translate_left_50px"]="0° (translation)"
    ["translate_right_50px"]="0° (translation)"
    ["translate_up_50px"]="0° (translation)"
    ["translate_down_50px"]="0° (translation)"
    ["rotate_90ccw"]="90° CCW"
    ["rotate_90cw"]="-90° CW"
    ["rotate_180"]="180° or -180°"
    ["rotate_45ccw"]="45° CCW"
    ["rotate_30cw"]="-30° CW"
    ["rotate_5deg"]="5°"
)

for img in translate_left_50px translate_right_50px translate_up_50px translate_down_50px rotate_90ccw rotate_90cw rotate_180 rotate_45ccw rotate_30cw rotate_5deg; do
    echo "Test: $img"
    echo "  Expected: ${expected[$img]}"
    result=$(python3 test_alignment_with_images.py --template "$template" --image "test_images_synthetic/${img}.png" --method hybrid 2>&1)
    rotation=$(echo "$result" | grep "Rotation offset:" | awk '{print $3}')
    scale=$(echo "$result" | grep "Scale factor:" | awk '{print $3}')
    movecloser=$(echo "$result" | grep "moveCloser:" | awk '{print $2}')
    echo "  Detected: rotation=$rotation, scale=$scale, moveCloser=$movecloser"
    echo ""
done

echo "=== SYNTHETIC TEST COMPLETE ==="
