#!/bin/bash
# Setup RTSP Proxy for WSL2
# This script sets up a local proxy to access the phone camera from WSL2

PHONE_IP="10.0.0.24"
RTSP_PORT="8554"
PHONE_URL="rtsp://${PHONE_IP}:${RTSP_PORT}/live.sdp"
LOCAL_URL="rtsp://localhost:${RTSP_PORT}/live.sdp"

echo "============================================================"
echo "RTSP Proxy Setup for WSL2"
echo "============================================================"
echo ""
echo "This script will set up a local proxy to access your phone"
echo "camera from WSL2, working around WSL2 networking limitations."
echo ""
echo "Phone RTSP URL: $PHONE_URL"
echo "Proxy URL: $LOCAL_URL"
echo ""

# Check if socat is installed
if ! command -v socat &> /dev/null; then
    echo "⚠ socat is not installed"
    echo ""
    echo "Installing socat..."
    echo "Please enter your sudo password when prompted:"
    echo ""
    
    if sudo apt-get update && sudo apt-get install -y socat; then
        echo "✓ socat installed successfully!"
    else
        echo "✗ Failed to install socat"
        echo ""
        echo "Please install manually with:"
        echo "  sudo apt-get update && sudo apt-get install -y socat"
        exit 1
    fi
else
    echo "✓ socat is already installed"
fi

echo ""

# Check if phone is reachable
echo "Testing connection to phone ($PHONE_IP)..."
if ping -c 2 -W 2 $PHONE_IP &> /dev/null; then
    echo "✓ Phone is reachable"
else
    echo "✗ Phone is not reachable"
    echo ""
    echo "Please ensure:"
    echo "  1. Your phone is on the same WiFi network"
    echo "  2. The IP address is correct: $PHONE_IP"
    echo ""
    exit 1
fi

echo ""

# Check if port is already in use
if netstat -tuln | grep ":${RTSP_PORT}" &> /dev/null; then
    echo "⚠ Port $RTSP_PORT is already in use"
    echo ""
    echo "Attempting to stop existing socat processes..."
    pkill socat
    sleep 1
fi

# Start socat proxy
echo "Starting RTSP proxy..."
echo "  Forwarding: localhost:$RTSP_PORT → $PHONE_IP:$RTSP_PORT"
echo ""

socat TCP4-LISTEN:${RTSP_PORT},fork,reuseaddr TCP4:${PHONE_IP}:${RTSP_PORT} &
SOCAT_PID=$!

sleep 2

# Check if socat is running
if ps -p $SOCAT_PID > /dev/null; then
    echo "✓ RTSP proxy is running (PID: $SOCAT_PID)"
    echo ""
    echo "============================================================"
    echo "Setup Complete!"
    echo "============================================================"
    echo ""
    echo "You can now use: $LOCAL_URL"
    echo ""
    echo "Update your configuration files:"
    echo ""
    echo "1. .env.local:"
    echo "   VITE_LINE1_MAIN_STREAM_URL=$LOCAL_URL"
    echo ""
    echo "2. backend/phone_camera_config.json:"
    echo '   "rtsp_url": "'$LOCAL_URL'"'
    echo ""
    echo "Test the connection:"
    echo "  cd /home/totech711/projects/ford-vision-alignment/backend"
    echo "  python3 test_phone_camera.py"
    echo ""
    echo "Start the server:"
    echo "  python3 start_with_phone_camera.py"
    echo ""
    echo "============================================================"
    echo "Important Notes:"
    echo "============================================================"
    echo ""
    echo "- The proxy will stop when you close this terminal or restart WSL2"
    echo "- To stop the proxy manually: kill $SOCAT_PID"
    echo "- To restart the proxy: run this script again"
    echo ""
    echo "For a permanent solution, see: WSL2_FIX_INSTRUCTIONS.md"
    echo ""
else
    echo "✗ Failed to start RTSP proxy"
    echo ""
    echo "Check if the port is available:"
    echo "  netstat -tuln | grep $RTSP_PORT"
    echo ""
    exit 1
fi


