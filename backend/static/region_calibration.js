// Region Calibration Client-Side Logic

// State management
const state = {
  currentImage: null,
  calibrationPoints: [],
  isCalibrated: false,
  webcamStream: null,
  webcamActive: false,
  phoneCameraActive: false,
  detectionInterval: null
};

// Canvas setup
let canvas, ctx;

// Point colors
const POINT_COLORS = ['#e74c3c', '#3498db', '#f39c12', '#2ecc71'];
const POINT_LABELS = ['1', '2', '3', '4'];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  console.log('Region Calibration System initialized');

  // Get canvas element
  canvas = document.getElementById('mainCanvas');
  if (!canvas) {
    console.error('Canvas not found!');
    return;
  }
  ctx = canvas.getContext('2d');

  console.log('Canvas initialized:', canvas.width, 'x', canvas.height);

  // Add canvas click handler
  canvas.addEventListener('click', handleCanvasClick);
  console.log('Click handler attached to canvas');

  // Initialize button states
  updateButtonStates();
  console.log('Button states initialized');

  // Check server status
  checkServerStatus();
});

// Upload image
function uploadImage() {
  document.getElementById('fileInput').click();
}

// Handle file selection
function handleFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      state.currentImage = img;

      // If already calibrated, keep calibration and run detection on new image
      if (state.isCalibrated) {
        drawImageOnCanvas(img);
        showNotification('New image loaded - running alignment detection...', 'info');
        detectAlignment();
      } else {
        // If not calibrated, clear points for new calibration
        clearPoints();
        showNotification('Image loaded successfully', 'success');
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// Draw image on canvas
function drawImageOnCanvas(img) {
  // Calculate dimensions to fit canvas while maintaining aspect ratio
  const maxWidth = canvas.width;
  const maxHeight = canvas.height;
  let width = img.width;
  let height = img.height;

  const ratio = Math.min(maxWidth / width, maxHeight / height);
  width *= ratio;
  height *= ratio;

  // Center the image
  const x = (canvas.width - width) / 2;
  const y = (canvas.height - height) / 2;

  // Clear canvas and draw image
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, x, y, width, height);

  // Store image dimensions for point calculation
  canvas.dataset.imageX = x;
  canvas.dataset.imageY = y;
  canvas.dataset.imageWidth = width;
  canvas.dataset.imageHeight = height;
  canvas.dataset.originalWidth = img.width;
  canvas.dataset.originalHeight = img.height;
}

// Handle canvas click for point selection
function handleCanvasClick(event) {
  console.log('Canvas clicked!', event.clientX, event.clientY);

  if (state.isCalibrated) {
    console.log('Already calibrated, ignoring click');
    return;
  }
  if (state.calibrationPoints.length >= 4) {
    console.log('Already have 4 points, ignoring click');
    return;
  }
  if (!state.currentImage) {
    console.log('No image loaded');
    showNotification('Please load an image first', 'error');
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  // Scale to canvas coordinates
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const canvasX = x * scaleX;
  const canvasY = y * scaleY;

  console.log('Click coordinates:', { canvasX, canvasY });

  // Check if click is within image bounds
  const imgX = parseFloat(canvas.dataset.imageX || 0);
  const imgY = parseFloat(canvas.dataset.imageY || 0);
  const imgW = parseFloat(canvas.dataset.imageWidth || canvas.width);
  const imgH = parseFloat(canvas.dataset.imageHeight || canvas.height);

  console.log('Image bounds:', { imgX, imgY, imgW, imgH });

  if (canvasX < imgX || canvasX > imgX + imgW ||
    canvasY < imgY || canvasY > imgY + imgH) {
    console.log('Click outside image bounds');
    showNotification('Please click within the image bounds', 'error');
    return;
  }

  // Convert to original image coordinates
  const originalX = (canvasX - imgX) / imgW * parseFloat(canvas.dataset.originalWidth);
  const originalY = (canvasY - imgY) / imgH * parseFloat(canvas.dataset.originalHeight);

  // Add point
  state.calibrationPoints.push({
    canvasX: canvasX,
    canvasY: canvasY,
    originalX: originalX,
    originalY: originalY
  });

  console.log(`Added point ${state.calibrationPoints.length}:`, { originalX, originalY });

  // Update UI
  updatePointsDisplay();
  redrawPoints();

  // Enable buttons - with robust updates
  updateButtonStates();
}

// Update button states based on current state
function updateButtonStates() {
  const clearBtn = document.getElementById('clearBtn');
  const calibrateBtn = document.getElementById('calibrateBtn');
  const pointCount = state.calibrationPoints.length;

  console.log(`Updating button states: ${pointCount} points selected`);

  // Clear button - enable if we have any points
  if (clearBtn) {
    clearBtn.disabled = pointCount === 0;
    console.log(`Clear button: ${clearBtn.disabled ? 'disabled' : 'enabled'}`);
  } else {
    console.error('Clear button not found!');
  }

  // Calibrate button - enable only with 4 points
  if (calibrateBtn) {
    calibrateBtn.disabled = pointCount !== 4;
    calibrateBtn.textContent = `✓ Calibrate (${pointCount}/4 points)`;
    console.log(`Calibrate button: ${calibrateBtn.disabled ? 'disabled' : 'enabled'}, text: "${calibrateBtn.textContent}"`);
  } else {
    console.error('Calibrate button not found!');
  }
}

// Redraw points on canvas
function redrawPoints() {
  console.log(`redrawPoints() called with ${state.calibrationPoints.length} points`);

  if (!state.currentImage) {
    console.log('No current image, skipping redraw');
    return;
  }

  // Redraw image
  drawImageOnCanvas(state.currentImage);
  console.log('Image redrawn on canvas');

  // Draw points
  state.calibrationPoints.forEach((point, index) => {
    console.log(`Drawing point ${index + 1} at (${point.canvasX}, ${point.canvasY})`);

    // Draw larger outer circle with border for visibility
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(point.canvasX, point.canvasY, 12, 0, 2 * Math.PI);
    ctx.stroke();

    // Draw point
    ctx.fillStyle = POINT_COLORS[index];
    ctx.beginPath();
    ctx.arc(point.canvasX, point.canvasY, 10, 0, 2 * Math.PI);
    ctx.fill();

    // Draw label
    ctx.fillStyle = 'white';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 3;
    ctx.strokeText(POINT_LABELS[index], point.canvasX, point.canvasY);
    ctx.fillText(POINT_LABELS[index], point.canvasX, point.canvasY);

    // Draw connection lines
    if (index > 0) {
      ctx.strokeStyle = POINT_COLORS[index];
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(state.calibrationPoints[index - 1].canvasX,
        state.calibrationPoints[index - 1].canvasY);
      ctx.lineTo(point.canvasX, point.canvasY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });

  // Close the quadrilateral if 4 points
  if (state.calibrationPoints.length === 4) {
    console.log('Drawing quadrilateral region');

    // Draw final connection line
    ctx.strokeStyle = POINT_COLORS[3];
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(state.calibrationPoints[3].canvasX, state.calibrationPoints[3].canvasY);
    ctx.lineTo(state.calibrationPoints[0].canvasX, state.calibrationPoints[0].canvasY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fill the region with semi-transparent overlay
    ctx.fillStyle = 'rgba(0, 255, 0, 0.1)';
    ctx.beginPath();
    ctx.moveTo(state.calibrationPoints[0].canvasX, state.calibrationPoints[0].canvasY);
    ctx.lineTo(state.calibrationPoints[1].canvasX, state.calibrationPoints[1].canvasY);
    ctx.lineTo(state.calibrationPoints[2].canvasX, state.calibrationPoints[2].canvasY);
    ctx.lineTo(state.calibrationPoints[3].canvasX, state.calibrationPoints[3].canvasY);
    ctx.closePath();
    ctx.fill();

    console.log('✅ Region visualization complete');
  }

  console.log('redrawPoints() complete');
}

// Update points display
function updatePointsDisplay() {
  const labels = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'];
  state.calibrationPoints.forEach((point, index) => {
    document.getElementById(`point${index + 1}`).textContent =
      `(${Math.round(point.originalX)}, ${Math.round(point.originalY)})`;
  });

  // Update remaining points
  for (let i = state.calibrationPoints.length; i < 4; i++) {
    document.getElementById(`point${i + 1}`).textContent = 'Not selected';
  }
}

// Clear points
function clearPoints() {
  console.log('Clearing all points');
  state.calibrationPoints = [];
  updatePointsDisplay();
  if (state.currentImage) {
    drawImageOnCanvas(state.currentImage);
  }
  updateButtonStates();
}

// Calibrate
async function calibrate() {
  console.log('Calibrate function called');
  console.log('Current points:', state.calibrationPoints.length);

  if (state.calibrationPoints.length !== 4) {
    console.warn('Not enough points:', state.calibrationPoints.length);
    showNotification('Please select exactly 4 points', 'error');
    return;
  }

  if (!state.currentImage) {
    console.warn('No image loaded');
    showNotification('No image loaded', 'error');
    return;
  }

  console.log('Getting image as base64...');
  // Get image as base64
  const imageBase64 = getCanvasImageBase64();
  console.log('Image base64 length:', imageBase64.length);

  // Prepare points (in original image coordinates)
  const points = state.calibrationPoints.map(p => [p.originalX, p.originalY]);
  console.log('Points to send:', points);

  // Send calibration request
  try {
    console.log('Sending calibration request to /api/calibrate...');
    const response = await fetch('/api/calibrate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        image: imageBase64,
        points: points
      })
    });

    console.log('Response status:', response.status);
    const data = await response.json();
    console.log('Response data:', data);

    if (data.success) {
      console.log('Calibration successful!');
      state.isCalibrated = true;

      const statusDot = document.getElementById('statusDot');
      const statusText = document.getElementById('statusText');
      const statusDetail = document.getElementById('statusDetail');
      const resetBtn = document.getElementById('resetBtn');

      if (statusDot) {
        statusDot.classList.remove('inactive');
        statusDot.classList.add('active');
        console.log('Status dot updated to active');
      }

      if (statusText) {
        statusText.textContent = 'Calibrated';
        console.log('Status text updated to Calibrated');
      }

      if (statusDetail) {
        statusDetail.textContent = `Template: ${data.template_id}`;
        console.log('Status detail updated:', data.template_id);
      }

      if (resetBtn) {
        resetBtn.disabled = false;
        console.log('Reset button enabled');
      }

      showNotification('Calibration successful!', 'success');

      // Show alignment panels immediately
      document.getElementById('alignmentPanel').style.display = 'block';
      document.getElementById('qualityPanel').style.display = 'block';

      // Run initial detection immediately
      console.log('Running initial alignment detection...');
      setTimeout(() => detectAlignment(), 100);

      // Start continuous detection if webcam or phone camera is active
      if (state.webcamActive || state.phoneCameraActive) {
        console.log('Starting continuous detection (camera active)');
        startContinuousDetection();
      }
    } else {
      console.error('Calibration failed:', data.error);
      showNotification(`Calibration failed: ${data.error}`, 'error');
    }
  } catch (error) {
    console.error('Calibration error:', error);
    showNotification('Calibration request failed', 'error');
  }
}

// Get canvas image as base64
function getCanvasImageBase64() {
  // Create temporary canvas with just the image (no points)
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = parseFloat(canvas.dataset.originalWidth);
  tempCanvas.height = parseFloat(canvas.dataset.originalHeight);
  const tempCtx = tempCanvas.getContext('2d');
  tempCtx.drawImage(state.currentImage, 0, 0);

  return tempCanvas.toDataURL('image/jpeg');
}

// Start webcam
async function startWebcam() {
  if (state.webcamActive) {
    stopWebcam();
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 960 }
    });

    state.webcamStream = stream;
    state.webcamActive = true;

    const video = document.getElementById('videoElement');
    video.srcObject = stream;

    document.getElementById('webcamBtn').textContent = '⏹ Stop Webcam';
    document.getElementById('webcamBtn').classList.remove('btn-primary');
    document.getElementById('webcamBtn').classList.add('btn-danger');

    // Capture frames to canvas
    video.addEventListener('loadedmetadata', () => {
      captureWebcamFrame();
    });

    showNotification('Webcam started', 'success');
  } catch (error) {
    console.error('Webcam error:', error);
    showNotification('Failed to access webcam', 'error');
  }
}

// Stop webcam
function stopWebcam() {
  if (state.webcamStream) {
    state.webcamStream.getTracks().forEach(track => track.stop());
    state.webcamStream = null;
  }

  state.webcamActive = false;

  if (state.detectionInterval) {
    clearInterval(state.detectionInterval);
    state.detectionInterval = null;
  }

  document.getElementById('webcamBtn').textContent = '📷 Start Webcam';
  document.getElementById('webcamBtn').classList.remove('btn-danger');
  document.getElementById('webcamBtn').classList.add('btn-primary');
}

// Capture webcam frame
function captureWebcamFrame() {
  if (!state.webcamActive) return;

  const video = document.getElementById('videoElement');

  if (video.readyState === video.HAVE_ENOUGH_DATA) {
    const img = new Image();
    img.onload = () => {
      state.currentImage = img;

      // If NOT calibrated, update the canvas to show live view for point selection
      if (!state.isCalibrated) {
        drawImageOnCanvas(img);
        redrawPoints(); // Redraw calibration points on new frame
      } else {
        // If calibrated, only update the image data for detection
        // Don't redraw the canvas to avoid visual flickering
        // Just detect alignment on the new frame
        detectAlignment();
      }
    };

    // Create canvas from video
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(video, 0, 0);
    img.src = tempCanvas.toDataURL('image/jpeg');
  }

  // Schedule next capture
  setTimeout(captureWebcamFrame, 500); // 2 FPS
}

// Start continuous detection
function startContinuousDetection() {
  if (state.detectionInterval) {
    clearInterval(state.detectionInterval);
  }

  // Only use interval for webcam, phone camera already detects on each frame
  if (state.webcamActive) {
    state.detectionInterval = setInterval(() => {
      if (state.webcamActive && state.isCalibrated) {
        detectAlignment();
      }
    }, 1000); // 1 FPS for detection
    console.log('Started continuous detection interval for webcam');
  } else if (state.phoneCameraActive) {
    console.log('Phone camera active - detection happens on each frame capture');
  }
}

// Detect alignment
async function detectAlignment() {
  console.log('detectAlignment() called, isCalibrated:', state.isCalibrated, 'hasImage:', !!state.currentImage);

  if (!state.isCalibrated) {
    console.log('Skipping detection - not calibrated yet');
    return;
  }

  if (!state.currentImage) {
    console.log('Skipping detection - no current image');
    return;
  }

  console.log('Starting alignment detection...');
  const imageBase64 = getCanvasImageBase64();

  try {
    const response = await fetch('/api/detect_alignment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        image: imageBase64
      })
    });

    const data = await response.json();
    console.log('Alignment detection response:', data);

    if (data.success) {
      console.log('✅ Alignment detected successfully!');
      // Draw alignment arrow on canvas
      drawAlignmentArrow(data);

      // Update displays
      updateAlignmentDisplay(data);
      updateQualityMetrics(data.lighting_offset);

      // Ensure panels are visible
      document.getElementById('alignmentPanel').style.display = 'block';
      document.getElementById('qualityPanel').style.display = 'block';
    } else {
      console.warn('Alignment detection failed:', data.error);
      // Keep panels visible but show error state
      document.getElementById('alignmentPanel').style.display = 'block';
      document.getElementById('percentMatch').textContent = 'ERROR';
      document.getElementById('regionStatus').textContent = 'DETECTION FAILED';
      document.getElementById('regionStatus').className = 'region-status outside';
      // Clear arrow if detection fails
      redrawPoints();
      showNotification(`Detection failed: ${data.error}`, 'error');
    }
  } catch (error) {
    console.error('Detection error:', error);
    // Keep panels visible but show error state
    document.getElementById('alignmentPanel').style.display = 'block';
    document.getElementById('percentMatch').textContent = 'ERROR';
    document.getElementById('regionStatus').textContent = 'NETWORK ERROR';
    document.getElementById('regionStatus').className = 'region-status outside';
    redrawPoints();
    showNotification('Detection request failed - check console', 'error');
  }
}

// Draw alignment arrow from calibration center to current object center
function drawAlignmentArrow(data) {
  if (!data.calibration_center || !data.current_center) return;

  // Redraw image and points first
  drawImageOnCanvas(state.currentImage);
  redrawPoints();

  // Convert original image coordinates to canvas coordinates
  const imgX = parseFloat(canvas.dataset.imageX || 0);
  const imgY = parseFloat(canvas.dataset.imageY || 0);
  const imgW = parseFloat(canvas.dataset.imageWidth || canvas.width);
  const imgH = parseFloat(canvas.dataset.imageHeight || canvas.height);
  const origW = parseFloat(canvas.dataset.originalWidth);
  const origH = parseFloat(canvas.dataset.originalHeight);

  const scaleX = imgW / origW;
  const scaleY = imgH / origH;

  const fromX = imgX + data.calibration_center.x * scaleX;
  const fromY = imgY + data.calibration_center.y * scaleY;
  const toX = imgX + data.current_center.x * scaleX;
  const toY = imgY + data.current_center.y * scaleY;

  // Draw arrow
  const headLen = 20;
  const angle = Math.atan2(toY - fromY, toX - fromX);

  // Arrow line
  ctx.strokeStyle = '#00ff00';
  ctx.lineWidth = 4;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  // Arrow head
  ctx.fillStyle = '#00ff00';
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - headLen * Math.cos(angle - Math.PI / 6),
    toY - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(toX - headLen * Math.cos(angle + Math.PI / 6),
    toY - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();

  // Draw labels
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.font = 'bold 14px Arial';
  ctx.textAlign = 'center';

  // "TARGET" at calibration center
  ctx.strokeText('TARGET', fromX, fromY - 10);
  ctx.fillText('TARGET', fromX, fromY - 10);

  // "CURRENT" at object center
  ctx.strokeText('CURRENT', toX, toY - 10);
  ctx.fillText('CURRENT', toX, toY - 10);
}

// Update alignment display
function updateAlignmentDisplay(data) {
  // Update overall match percentage
  const percentMatch = data.percent_match || 0;
  document.getElementById('percentMatch').textContent = `${percentMatch.toFixed(1)}%`;

  // Update match quality assessment
  let matchQuality = 'POOR';
  if (percentMatch >= 95) matchQuality = 'EXCELLENT';
  else if (percentMatch >= 85) matchQuality = 'GOOD';
  else if (percentMatch >= 70) matchQuality = 'FAIR';
  document.getElementById('matchQuality').textContent = matchQuality;

  // Update rotation and scale display
  const rotation = data.rotation_offset || 0;
  const scale = data.scale_factor || 1.0;
  document.getElementById('displayRotation').textContent = `${rotation.toFixed(2)}°`;
  document.getElementById('displayScale').textContent = `${scale.toFixed(3)}x`;

  // Update region status
  const regionStatus = document.getElementById('regionStatus');
  const status = data.lighting_offset?.region_status || 'UNKNOWN';
  regionStatus.textContent = status;
  regionStatus.className = 'region-status ' + status.toLowerCase();

  // Update movement instructions with detailed formatting
  // Use the instruction values instead of raw offsets
  const moveRight = data.instructions?.moveRight || 0;
  const moveUp = data.instructions?.moveUp || 0;
  const rotateCCW = data.instructions?.rotateCCW || 0;
  const moveCloser = data.instructions?.moveCloser || 0;

  document.getElementById('moveRight').textContent =
    `${moveRight.toFixed(2)} mm ${moveRight > 0 ? '→' : moveRight < 0 ? '←' : ''}`;
  document.getElementById('moveUp').textContent =
    `${moveUp.toFixed(2)} mm ${moveUp > 0 ? '↑' : moveUp < 0 ? '↓' : ''}`;
  document.getElementById('rotateCCW').textContent =
    `${rotateCCW.toFixed(2)}° ${rotateCCW > 0 ? '↺' : rotateCCW < 0 ? '↻' : ''}`;
  document.getElementById('moveCloser').textContent =
    `${moveCloser.toFixed(2)} mm ${moveCloser > 0 ? '↑' : moveCloser < 0 ? '↓' : ''}`;

  // Update directional indicators
  updateDirectionalGuide(data.instructions);

  // Update lighting metrics
  updateLightingMetrics(data.lighting_offset);

  console.log(`✅ Alignment updated: ${percentMatch.toFixed(1)}% match, ${status} region`);
}

// Update directional guide
function updateDirectionalGuide(instructions) {
  // Clear all active states
  ['up', 'down', 'left', 'right'].forEach(dir => {
    document.getElementById(`dir-${dir}`).classList.remove('active');
  });

  // Determine primary direction
  const threshold = 5.0; // mm

  if (Math.abs(instructions.moveRight) > threshold) {
    if (instructions.moveRight > 0) {
      document.getElementById('dir-right').classList.add('active');
    } else {
      document.getElementById('dir-left').classList.add('active');
    }
  }

  if (Math.abs(instructions.moveUp) > threshold) {
    if (instructions.moveUp > 0) {
      document.getElementById('dir-down').classList.add('active');
    } else {
      document.getElementById('dir-up').classList.add('active');
    }
  }
}

// Update quality metrics
function updateQualityMetrics(lighting) {
  if (!lighting) return;

  const metrics = ['brightness', 'contrast', 'clipping', 'saturation'];

  metrics.forEach(metric => {
    const change = lighting[metric] || 0;
    const master = lighting[`${metric}_master`] || 0;
    const current = lighting[`${metric}_current`] || 0;

    // Update change percentage
    const changeEl = document.getElementById(`${metric}Change`);
    changeEl.textContent = `${change > 0 ? '+' : ''}${change.toFixed(1)}%`;
    changeEl.className = 'metric-change ' +
      (Math.abs(change) < 5 ? 'neutral' : (change > 0 ? 'positive' : 'negative'));

    // Update values
    document.getElementById(`${metric}Master`).textContent = master.toFixed(2);
    document.getElementById(`${metric}Current`).textContent = current.toFixed(2);

    // Update bar
    const barWidth = Math.min(100, Math.abs(change) * 5);
    document.getElementById(`${metric}Bar`).style.width = `${barWidth}%`;
  });
}

// Update lighting metrics in movement instructions section
function updateLightingMetrics(lighting) {
  if (!lighting) {
    console.warn('No lighting data provided to updateLightingMetrics');
    return;
  }

  // Brightness - show current value and percentage change
  const brightness = lighting.brightness || 0;
  const brightnessCurrent = lighting.brightness_current || 0;
  const brightnessEl = document.getElementById('lightingBrightness');
  if (brightnessEl) {
    const symbol = brightness > 0 ? '↑' : brightness < 0 ? '↓' : '•';
    const color = Math.abs(brightness) < 5 ? '#2ecc71' : Math.abs(brightness) < 15 ? '#f39c12' : '#e74c3c';
    brightnessEl.innerHTML = `<span style="color: ${color}">${brightnessCurrent.toFixed(1)} (${brightness > 0 ? '+' : ''}${brightness.toFixed(1)}%) ${symbol}</span>`;
  }

  // Contrast - show current value and percentage change
  const contrast = lighting.contrast || 0;
  const contrastCurrent = lighting.contrast_current || 0;
  const contrastEl = document.getElementById('lightingContrast');
  if (contrastEl) {
    const symbol = contrast > 0 ? '↑' : contrast < 0 ? '↓' : '•';
    const color = Math.abs(contrast) < 5 ? '#2ecc71' : Math.abs(contrast) < 15 ? '#f39c12' : '#e74c3c';
    contrastEl.innerHTML = `<span style="color: ${color}">${contrastCurrent.toFixed(1)} (${contrast > 0 ? '+' : ''}${contrast.toFixed(1)}%) ${symbol}</span>`;
  }

  // Focus - show current value and percentage change
  const focus = lighting.focus || 0;
  const focusCurrent = lighting.focus_current || 0;
  const focusEl = document.getElementById('lightingFocus');
  if (focusEl) {
    const symbol = focus > 0 ? '↑' : focus < 0 ? '↓' : '•';
    const color = Math.abs(focus) < 10 ? '#2ecc71' : Math.abs(focus) < 25 ? '#f39c12' : '#e74c3c';
    focusEl.innerHTML = `<span style="color: ${color}">${focusCurrent.toFixed(1)} (${focus > 0 ? '+' : ''}${focus.toFixed(1)}%) ${symbol}</span>`;
  }

  // Sharpness - show current value and percentage change
  const sharpness = lighting.sharpness || 0;
  const sharpnessCurrent = lighting.sharpness_current || 0;
  const sharpnessEl = document.getElementById('lightingSharpness');
  if (sharpnessEl) {
    const symbol = sharpness > 0 ? '↑' : sharpness < 0 ? '↓' : '•';
    const color = Math.abs(sharpness) < 10 ? '#2ecc71' : Math.abs(sharpness) < 25 ? '#f39c12' : '#e74c3c';
    sharpnessEl.innerHTML = `<span style="color: ${color}">${sharpnessCurrent.toFixed(1)} (${sharpness > 0 ? '+' : ''}${sharpness.toFixed(1)}%) ${symbol}</span>`;
  }

  console.log('Lighting metrics updated');
}

// Toggle phone camera input
function togglePhoneCamera() {
  const input = document.getElementById('phoneCameraInput');
  if (input.style.display === 'none') {
    input.style.display = 'block';
  } else {
    input.style.display = 'none';
  }
}

// Connect to phone camera stream
async function connectPhoneCamera() {
  const streamUrl = document.getElementById('streamUrl').value.trim();

  if (!streamUrl) {
    showNotification('Please enter a stream URL', 'error');
    return;
  }

  try {
    showNotification('Connecting to camera...', 'info');

    const response = await fetch('/api/camera/connect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        stream_url: streamUrl
      })
    });

    const data = await response.json();

    if (data.success) {
      state.phoneCameraActive = true;
      document.getElementById('connectBtn').style.display = 'none';
      document.getElementById('disconnectBtn').style.display = 'inline-block';
      document.getElementById('phoneCameraBtn').classList.remove('btn-primary');
      document.getElementById('phoneCameraBtn').classList.add('btn-danger');
      document.getElementById('streamUrl').disabled = true;

      showNotification(`Connected via ${data.handler}!`, 'success');

      // Start capturing frames
      capturePhoneCameraFrame();
    } else {
      showNotification(`Connection failed: ${data.error}`, 'error');
    }
  } catch (error) {
    console.error('Connection error:', error);
    showNotification('Failed to connect to camera', 'error');
  }
}

// Disconnect from phone camera stream
async function disconnectPhoneCamera() {
  try {
    const response = await fetch('/api/camera/disconnect', {
      method: 'POST'
    });

    const data = await response.json();

    if (data.success) {
      state.phoneCameraActive = false;
      document.getElementById('connectBtn').style.display = 'inline-block';
      document.getElementById('disconnectBtn').style.display = 'none';
      document.getElementById('phoneCameraBtn').classList.remove('btn-danger');
      document.getElementById('phoneCameraBtn').classList.add('btn-primary');
      document.getElementById('streamUrl').disabled = false;

      if (state.detectionInterval) {
        clearInterval(state.detectionInterval);
        state.detectionInterval = null;
      }

      showNotification('Disconnected from camera', 'info');
    }
  } catch (error) {
    console.error('Disconnection error:', error);
    showNotification('Failed to disconnect from camera', 'error');
  }
}

// Capture frame from phone camera
async function capturePhoneCameraFrame() {
  if (!state.phoneCameraActive) return;

  try {
    const response = await fetch('/api/camera/frame');
    const data = await response.json();

    if (data.success && data.frame) {
      console.log('Phone camera frame received, size:', data.width, 'x', data.height);
      const img = new Image();
      img.onload = () => {
        state.currentImage = img;
        drawImageOnCanvas(img);
        redrawPoints(); // Redraw calibration points on new frame

        // If calibrated, detect alignment
        if (state.isCalibrated) {
          console.log('Phone camera frame loaded, triggering alignment detection');
          detectAlignment();
        } else {
          console.log('Phone camera frame loaded, but not calibrated yet');
        }
      };
      img.src = data.frame;
    } else {
      console.warn('No frame available from camera:', data.error);
    }
  } catch (error) {
    console.error('Frame capture error:', error);
  }

  // Schedule next capture
  if (state.phoneCameraActive) {
    setTimeout(capturePhoneCameraFrame, 500); // 2 FPS
  }
}

// Reset calibration
async function resetCalibration() {
  if (!confirm('Are you sure you want to reset calibration?')) return;

  try {
    const response = await fetch('/api/reset', {
      method: 'POST'
    });

    const data = await response.json();

    if (data.success) {
      state.isCalibrated = false;
      clearPoints();

      document.getElementById('statusDot').classList.remove('active');
      document.getElementById('statusDot').classList.add('inactive');
      document.getElementById('statusText').textContent = 'No Calibration';
      document.getElementById('statusDetail').textContent =
        'Upload an image or start webcam, then select 4 points';
      document.getElementById('resetBtn').disabled = true;

      document.getElementById('alignmentPanel').style.display = 'none';
      document.getElementById('qualityPanel').style.display = 'none';

      if (state.detectionInterval) {
        clearInterval(state.detectionInterval);
        state.detectionInterval = null;
      }

      showNotification('Calibration reset', 'info');
    }
  } catch (error) {
    console.error('Reset error:', error);
    showNotification('Reset request failed', 'error');
  }
}

// Show notification
function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.style.animation = 'slideIn 0.3s ease reverse';
    setTimeout(() => {
      document.body.removeChild(notification);
    }, 300);
  }, 3000);
}

// Check server status
async function checkServerStatus() {
  try {
    const response = await fetch('/api/status');
    const data = await response.json();

    if (data.has_template) {
      state.isCalibrated = true;
      document.getElementById('statusDot').classList.remove('inactive');
      document.getElementById('statusDot').classList.add('active');
      document.getElementById('statusText').textContent = 'Calibrated';
      document.getElementById('statusDetail').textContent =
        `Template: ${data.template_id}`;
      document.getElementById('resetBtn').disabled = false;
    }
  } catch (error) {
    console.warn('Could not check server status:', error);
  }
}

