#!/usr/bin/env python3
"""
Start camera server and auto-initialize with phone camera
This script starts the server and automatically configures it to use the phone camera
"""

import requests
import time
import sys
import subprocess
import threading
import json
from pathlib import Path

# Load configuration from file
CONFIG_FILE = Path(__file__).parent / "phone_camera_config.json"

def load_camera_config():
    """Load camera configuration from JSON file"""
    try:
        if CONFIG_FILE.exists():
            with open(CONFIG_FILE, 'r') as f:
                config_data = json.load(f)
                return config_data.get("phone_camera", {})
        else:
            print(f"⚠ Config file not found: {CONFIG_FILE}")
            # Return default config
            return {
                "rtsp_url": "rtsp://10.0.0.24:8554/live.sdp",
                "width": 720,
                "height": 540,
                "fps": 30
            }
    except Exception as e:
        print(f"⚠ Failed to load config: {e}")
        return {
            "rtsp_url": "rtsp://10.0.0.24:8554/live.sdp",
            "width": 720,
            "height": 540,
            "fps": 30
        }

# Load phone camera configuration
phone_config = load_camera_config()
PHONE_RTSP_URL = phone_config.get("rtsp_url", "rtsp://10.0.0.24:8554/live.sdp")
SERVER_URL = "http://localhost:8000"
CAMERA_CONFIG = {
    "stream_url": PHONE_RTSP_URL,
    "width": phone_config.get("width", 720),
    "height": phone_config.get("height", 540),
    "fps": phone_config.get("fps", 30)
}

def wait_for_server(timeout=30):
    """Wait for the server to be ready"""
    print("Waiting for server to start...")
    start_time = time.time()
    
    while time.time() - start_time < timeout:
        try:
            response = requests.get(f"{SERVER_URL}/", timeout=2)
            if response.status_code == 200:
                print("✓ Server is ready!")
                return True
        except requests.exceptions.RequestException:
            pass
        time.sleep(1)
    
    print("✗ Server failed to start within timeout")
    return False

def initialize_camera():
    """Initialize camera with phone RTSP URL"""
    print(f"\nInitializing camera with RTSP URL: {PHONE_RTSP_URL}")
    
    try:
        response = requests.post(
            f"{SERVER_URL}/camera/initialize",
            json=CAMERA_CONFIG,
            timeout=10
        )
        
        if response.status_code == 200:
            result = response.json()
            if result.get("success"):
                print("✓ Camera initialized successfully!")
                print(f"  Device info: {result.get('status', {}).get('device_info')}")
                return True
            else:
                print("✗ Camera initialization failed")
                print(f"  Error: {result}")
                return False
        else:
            print(f"✗ Request failed with status {response.status_code}")
            print(f"  Response: {response.text}")
            return False
            
    except Exception as e:
        print(f"✗ Failed to initialize camera: {e}")
        return False

def start_capturing():
    """Start camera capturing"""
    print("\nStarting camera capture...")
    
    try:
        response = requests.post(
            f"{SERVER_URL}/camera/start",
            timeout=10
        )
        
        if response.status_code == 200:
            result = response.json()
            if result.get("success"):
                print("✓ Camera capturing started!")
                return True
            else:
                print("✗ Failed to start capturing")
                print(f"  Error: {result}")
                return False
        else:
            print(f"✗ Request failed with status {response.status_code}")
            return False
            
    except Exception as e:
        print(f"✗ Failed to start capturing: {e}")
        return False

def get_camera_status():
    """Get and display camera status"""
    try:
        response = requests.get(f"{SERVER_URL}/camera/status", timeout=5)
        if response.status_code == 200:
            status = response.json()
            print("\nCamera Status:")
            print(f"  Connected: {status.get('connected')}")
            print(f"  Capturing: {status.get('capturing')}")
            print(f"  Device info: {status.get('device_info')}")
            return status
    except Exception as e:
        print(f"✗ Failed to get camera status: {e}")
        return None

def start_server_in_background():
    """Start the server in a subprocess"""
    print("=" * 60)
    print("Starting Camera Server with Phone Camera")
    print("=" * 60)
    print()
    
    # Find camera_server.py in the current directory
    server_script = Path(__file__).parent / "camera_server.py"
    
    if not server_script.exists():
        print(f"✗ Server script not found: {server_script}")
        return None
    
    print(f"Starting server: {server_script}")
    
    try:
        # Start server as subprocess
        process = subprocess.Popen(
            [sys.executable, str(server_script)],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )
        
        return process
        
    except Exception as e:
        print(f"✗ Failed to start server: {e}")
        return None

def print_info():
    """Print useful information"""
    print("\n" + "=" * 60)
    print("Server Information")
    print("=" * 60)
    print(f"\nServer URL: {SERVER_URL}")
    print(f"API Documentation: {SERVER_URL}/docs")
    print(f"WebSocket Stream: ws://localhost:8000/camera/stream")
    print("\nUseful endpoints:")
    print(f"  - Get Status: GET {SERVER_URL}/camera/status")
    print(f"  - Get Frame: GET {SERVER_URL}/camera/frame")
    print(f"  - Stop Camera: POST {SERVER_URL}/camera/stop")
    print("\nPress Ctrl+C to stop the server")
    print("=" * 60 + "\n")

def main():
    """Main function"""
    # Start server in background
    server_process = start_server_in_background()
    
    if not server_process:
        sys.exit(1)
    
    try:
        # Wait for server to be ready
        if not wait_for_server():
            print("Server startup timeout")
            server_process.terminate()
            sys.exit(1)
        
        # Small delay to ensure server is fully ready
        time.sleep(2)
        
        # Initialize camera with phone RTSP URL
        if not initialize_camera():
            print("\n✗ Failed to initialize camera")
            print("Please check:")
            print(f"  1. Phone RTSP server is running")
            print(f"  2. RTSP URL is correct: {PHONE_RTSP_URL}")
            print(f"  3. Phone is accessible on the network")
            server_process.terminate()
            sys.exit(1)
        
        # Start capturing
        if not start_capturing():
            print("\n✗ Failed to start capturing")
            server_process.terminate()
            sys.exit(1)
        
        # Get status
        get_camera_status()
        
        # Print info
        print_info()
        
        # Keep server running
        print("Server is running with phone camera...")
        server_process.wait()
        
    except KeyboardInterrupt:
        print("\n\n✓ Shutting down server...")
        server_process.terminate()
        server_process.wait()
        print("✓ Server stopped")
        sys.exit(0)
    
    except Exception as e:
        print(f"\n✗ Error: {e}")
        server_process.terminate()
        sys.exit(1)

if __name__ == "__main__":
    main()

