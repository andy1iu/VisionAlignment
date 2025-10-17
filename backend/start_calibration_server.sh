#!/bin/bash
# Start Region Calibration Server

echo "=================================================="
echo "  Region Calibration Server - Startup Script"
echo "=================================================="
echo ""

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
fi

# Activate virtual environment
echo "Activating virtual environment..."
source venv/bin/activate

# Install dependencies
echo "Installing dependencies..."
pip install -q -r requirements-server.txt

echo ""
echo "=================================================="
echo "  Starting Server..."
echo "=================================================="
echo ""
echo "Access the UI at: http://localhost:5001"
echo ""
echo "Press Ctrl+C to stop the server"
echo ""

# Start server
python3 region_calibration_server.py

