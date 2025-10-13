#!/usr/bin/env python3
"""
Startup script for the Basler Camera Server
"""

import subprocess
import sys
import os
from pathlib import Path

def check_dependencies():
    """Check if required dependencies are installed"""
    try:
        import fastapi
        import uvicorn
        import cv2
        import numpy
        print("✓ FastAPI, Uvicorn, OpenCV, and NumPy are available")
    except ImportError as e:
        print(f"✗ Missing dependency: {e}")
        return False
    
    try:
        import pypylon
        print("✓ PyPylon is available")
    except ImportError:
        print("⚠ PyPylon not available - install with: pip install pypylon")
        print("  Note: PyPylon requires the Basler Pylon SDK to be installed")
    
    return True

def install_requirements():
    """Install Python requirements"""
    requirements_file = Path(__file__).parent / "requirements.txt"
    
    if requirements_file.exists():
        print("Installing Python requirements...")
        try:
            subprocess.check_call([
                sys.executable, "-m", "pip", "install", "-r", str(requirements_file)
            ])
            print("✓ Requirements installed successfully")
            return True
        except subprocess.CalledProcessError as e:
            print(f"✗ Failed to install requirements: {e}")
            return False
    else:
        print("⚠ requirements.txt not found")
        return False

def load_env_file():
    """Load environment variables from .env.local"""
    env_file = Path(__file__).parent.parent / '.env.local'

    if env_file.exists():
        print(f"Loading environment from: {env_file}")
        with open(env_file) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key, value = line.split('=', 1)
                    os.environ[key] = value
                    print(f"  ✓ Set {key}={value}")
        return True
    else:
        print(f"⚠ {env_file} not found - camera auto-start may not work")
        return False

def start_server():
    """Start the camera server"""
    print("Starting Basler Camera Server...")
    print("Server will be available at: http://localhost:8000")
    print("WebSocket endpoint: ws://localhost:8000/camera/stream")
    print("API documentation: http://localhost:8000/docs")
    print("\nPress Ctrl+C to stop the server\n")

    try:
        import uvicorn
        uvicorn.run(
            "camera_server:app",
            host="0.0.0.0",
            port=8000,
            reload=True,
            log_level="info"
        )
    except KeyboardInterrupt:
        print("\n✓ Server stopped")
    except Exception as e:
        print(f"✗ Failed to start server: {e}")

if __name__ == "__main__":
    print("Basler Camera Server Startup")
    print("=" * 40)

    # Ensure all paths are resolved relative to this file, regardless of where the script is executed from
    script_dir = Path(__file__).resolve().parent
    if Path.cwd() != script_dir:
        os.chdir(script_dir)
        print(f"Changed working directory to {script_dir}")
    
    # Check if we're in the right directory
    if not Path("camera_server.py").exists():
        print("✗ camera_server.py not found. Please verify the backend directory structure.")
        sys.exit(1)
    
    # Install requirements
    if not install_requirements():
        print("✗ Failed to install requirements")
        sys.exit(1)
    
    # Check dependencies
    if not check_dependencies():
        print("✗ Missing dependencies")
        sys.exit(1)

    # Load environment variables
    print("\nLoading environment variables...")
    load_env_file()

    # Start server
    start_server()
