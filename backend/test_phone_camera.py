#!/usr/bin/env python3
"""
Test script for connecting to phone camera via RTSP
This script tests the connection to a phone camera streaming via RTSP
"""

import cv2
import sys
import time

# Phone camera RTSP URL
PHONE_RTSP_URL = "rtsp://10.0.0.24:8554/live.sdp"

def check_network_connectivity():
    """Check if the phone is reachable on the network"""
    import subprocess
    print("Checking network connectivity to phone (10.0.0.24)...")
    
    try:
        result = subprocess.run(
            ["ping", "-c", "3", "-W", "2", "10.0.0.24"],
            capture_output=True,
            text=True,
            timeout=10
        )
        
        if result.returncode == 0:
            print("✓ Phone is reachable on the network!")
            return True
        else:
            print("✗ Phone is not reachable (ping failed)")
            print("  Make sure your phone and computer are on the same network")
            return False
    except Exception as e:
        print(f"✗ Network check failed: {e}")
        return False

def test_rtsp_connection():
    """Test RTSP connection directly with OpenCV"""
    print("=" * 60)
    print("Phone Camera RTSP Connection Test")
    print("=" * 60)
    print(f"\nTesting connection to: {PHONE_RTSP_URL}\n")
    
    # First check network connectivity
    if not check_network_connectivity():
        return False
    
    import os
    
    # Try TCP transport first (more reliable for mobile RTSP)
    print("\nAttempting connection with TCP transport...")
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp|stimeout;5000000"
    cap = cv2.VideoCapture(PHONE_RTSP_URL, cv2.CAP_FFMPEG)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 5000)
    cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, 5000)
    
    if cap.isOpened():
        print("✓ TCP connection opened!")
        
        # Try to read a frame with timeout
        print("Reading test frame (may take a few seconds)...")
        ret, frame = cap.read()
        
        if ret and frame is not None:
            print(f"✓ Frame captured successfully!")
            print(f"  - Frame size: {frame.shape[1]}x{frame.shape[0]}")
            print(f"  - Channels: {frame.shape[2]}")
            
            # Test continuous capture
            print("\nTesting continuous capture (3 frames)...")
            for i in range(3):
                ret, frame = cap.read()
                if ret:
                    print(f"  ✓ Frame {i+1}/3 captured")
                else:
                    print(f"  ✗ Frame {i+1}/3 failed")
                    break
                time.sleep(0.2)
            
            cap.release()
            print("\n✓ Connection test completed successfully (TCP)!")
            print("\nYou can now use this RTSP URL with the camera server.")
            return True
        else:
            print("✗ Failed to read frame from stream")
            print("  The connection opened but no frames are available.")
            print("  Please ensure the RTSP stream is actively broadcasting.")
            cap.release()
    else:
        print("✗ TCP connection failed")
        if cap:
            cap.release()
    
    # Try UDP transport as fallback
    print("\nAttempting connection with UDP transport...")
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;udp|stimeout;5000000"
    cap = cv2.VideoCapture(PHONE_RTSP_URL, cv2.CAP_FFMPEG)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 5000)
    cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, 5000)
    
    if cap.isOpened():
        print("✓ UDP connection opened!")
        
        print("Reading test frame (may take a few seconds)...")
        ret, frame = cap.read()
        
        if ret and frame is not None:
            print(f"✓ Frame captured successfully!")
            print(f"  - Frame size: {frame.shape[1]}x{frame.shape[0]}")
            print(f"  - Channels: {frame.shape[2]}")
            cap.release()
            print("\n✓ Connection test completed successfully (UDP)!")
            return True
        else:
            print("✗ Failed to read frame from stream")
            cap.release()
    else:
        print("✗ UDP connection also failed")
        if cap:
            cap.release()
    
    return False

def print_usage_instructions():
    """Print instructions for using the phone camera with the server"""
    print("\n" + "=" * 60)
    print("How to Use Phone Camera with Camera Server")
    print("=" * 60)
    print("\n1. Start the camera server:")
    print("   cd backend")
    print("   python3 start_server.py")
    print("\n2. Initialize the camera with your phone's RTSP URL:")
    print("   Use the following curl command or make this request from your frontend:")
    print()
    print('   curl -X POST http://localhost:8000/camera/initialize \\')
    print('     -H "Content-Type: application/json" \\')
    print('     -d \'{"stream_url": "' + PHONE_RTSP_URL + '", "width": 720, "height": 540}\'')
    print()
    print("3. Start capturing:")
    print('   curl -X POST http://localhost:8000/camera/start')
    print()
    print("4. Get a frame:")
    print('   curl http://localhost:8000/camera/frame')
    print()
    print("5. Or connect via WebSocket for real-time streaming:")
    print('   ws://localhost:8000/camera/stream')
    print()

if __name__ == "__main__":
    print("\nStarting phone camera connection test...\n")
    
    success = test_rtsp_connection()
    
    if success:
        print_usage_instructions()
        sys.exit(0)
    else:
        print("\n✗ Connection test failed!")
        print("\nTroubleshooting:")
        print("1. Ensure your phone is on the same network")
        print("2. Verify the RTSP URL is correct: " + PHONE_RTSP_URL)
        print("3. Check if the phone's RTSP server is running")
        print("4. Try pinging the phone: ping 10.0.0.24")
        print("5. Check firewall settings on both devices")
        sys.exit(1)

