#!/usr/bin/env python3
"""
Quick script to run the test camera server
"""

import subprocess
import sys
import os
from pathlib import Path

def main():
    print("Starting Test Camera Server...")
    print("This will simulate a Basler camera for testing")
    print("=" * 50)
    
    # Change to backend directory
    backend_dir = Path(__file__).parent / "backend"
    if not backend_dir.exists():
        print("Error: backend directory not found")
        sys.exit(1)
    
    # Run the test camera server
    try:
        subprocess.run([
            sys.executable, 
            str(backend_dir / "test_camera.py")
        ], cwd=str(backend_dir))
    except KeyboardInterrupt:
        print("\nTest camera server stopped")
    except Exception as e:
        print(f"Error running test camera: {e}")

if __name__ == "__main__":
    main()
