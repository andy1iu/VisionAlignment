#!/usr/bin/env python3
"""
Physical Basler Camera Connection Test Script
This script checks for connected Basler cameras and tests basic functionality
"""

import sys
import time

def test_pypylon_import():
    """Test if PyPylon can be imported"""
    try:
        from pypylon import pylon
        print("✓ PyPylon imported successfully")
        return pylon
    except ImportError as e:
        print(f"✗ Failed to import PyPylon: {e}")
        print("  Install with: pip install pypylon")
        return None

def test_camera_detection(pylon):
    """Test camera detection"""
    print("\n" + "="*50)
    print("DETECTING BASLER CAMERAS")
    print("="*50)
    
    try:
        # Get the transport layer factory
        tl_factory = pylon.TlFactory.GetInstance()
        
        # Enumerate all available devices
        devices = tl_factory.EnumerateDevices()
        
        if not devices:
            print("✗ No Basler cameras found")
            print("\nTroubleshooting:")
            print("1. Check camera connection (USB3 or GigE)")
            print("2. Install Basler Pylon SDK")
            print("3. Check camera drivers")
            print("4. Try running Pylon Viewer to test camera")
            return False
        
        print(f"✓ Found {len(devices)} camera(s):")
        
        for i, device in enumerate(devices):
            print(f"\nCamera {i+1}:")
            print(f"  Model: {device.GetModelName()}")
            print(f"  Serial: {device.GetSerialNumber()}")
            print(f"  Vendor: {device.GetVendorName()}")
            print(f"  Friendly Name: {device.GetFriendlyName()}")
            print(f"  Device Class: {device.GetDeviceClass()}")
        
        return True
        
    except Exception as e:
        print(f"✗ Error detecting cameras: {e}")
        return False

def test_camera_connection(pylon):
    """Test connecting to the first available camera"""
    print("\n" + "="*50)
    print("TESTING CAMERA CONNECTION")
    print("="*50)
    
    try:
        # Get the transport layer factory
        tl_factory = pylon.TlFactory.GetInstance()
        devices = tl_factory.EnumerateDevices()
        
        if not devices:
            print("✗ No cameras available for testing")
            return False
        
        # Try to create and open the first camera
        print(f"Attempting to connect to: {devices[0].GetModelName()}")
        
        camera = pylon.InstantCamera(tl_factory.CreateDevice(devices[0]))
        camera.Open()
        
        print("✓ Camera opened successfully")
        
        # Get camera information
        print(f"  Model: {camera.DeviceInfo.GetModelName()}")
        print(f"  Serial: {camera.DeviceInfo.GetSerialNumber()}")
        print(f"  Firmware: {camera.DeviceInfo.GetFirmwareVersion()}")
        
        # Test basic camera settings
        print("\nTesting camera settings...")
        
        # Get current pixel format
        pixel_format = camera.PixelFormat.GetValue()
        print(f"  Current Pixel Format: {pixel_format}")
        
        # Get exposure time range
        exposure_min = camera.ExposureTime.GetMin()
        exposure_max = camera.ExposureTime.GetMax()
        exposure_current = camera.ExposureTime.GetValue()
        print(f"  Exposure Time: {exposure_current} μs (range: {exposure_min} - {exposure_max})")
        
        # Get gain range
        gain_min = camera.Gain.GetMin()
        gain_max = camera.Gain.GetMax()
        gain_current = camera.Gain.GetValue()
        print(f"  Gain: {gain_current} (range: {gain_min} - {gain_max})")
        
        # Test setting exposure time
        try:
            test_exposure = min(exposure_current + 1000, exposure_max)
            camera.ExposureTime.SetValue(test_exposure)
            print(f"✓ Successfully set exposure time to {test_exposure} μs")
        except Exception as e:
            print(f"⚠ Could not set exposure time: {e}")
        
        # Test setting gain
        try:
            test_gain = min(gain_current + 1, gain_max)
            camera.Gain.SetValue(test_gain)
            print(f"✓ Successfully set gain to {test_gain}")
        except Exception as e:
            print(f"⚠ Could not set gain: {e}")
        
        # Close camera
        camera.Close()
        print("✓ Camera closed successfully")
        
        return True
        
    except Exception as e:
        print(f"✗ Error connecting to camera: {e}")
        return False

def test_image_capture(pylon):
    """Test capturing an image from the camera"""
    print("\n" + "="*50)
    print("TESTING IMAGE CAPTURE")
    print("="*50)
    
    try:
        # Get the transport layer factory
        tl_factory = pylon.TlFactory.GetInstance()
        devices = tl_factory.EnumerateDevices()
        
        if not devices:
            print("✗ No cameras available for testing")
            return False
        
        # Create and open camera
        camera = pylon.InstantCamera(tl_factory.CreateDevice(devices[0]))
        camera.Open()
        
        print("✓ Camera opened for image capture")
        
        # Set pixel format to RGB8
        camera.PixelFormat.SetValue(pylon.PixelType_RGB8packed)
        print("✓ Set pixel format to RGB8")
        
        # Start grabbing
        camera.StartGrabbing(pylon.GrabStrategy_LatestImageOnly)
        print("✓ Started grabbing")
        
        # Grab one image
        print("Capturing image...")
        grab_result = camera.RetrieveResult(5000, pylon.TimeoutHandling_ThrowException)
        
        if grab_result.GrabSucceeded():
            print("✓ Image captured successfully")
            print(f"  Image size: {grab_result.GetWidth()} x {grab_result.GetHeight()}")
            print(f"  Pixel type: {grab_result.GetPixelType()}")
            print(f"  Buffer size: {grab_result.GetBufferSize()} bytes")
            
            # Convert to OpenCV format for testing
            try:
                import cv2
                import numpy as np
                
                # Create converter
                converter = pylon.ImageFormatConverter()
                converter.OutputPixelFormat = pylon.PixelType_BGR8packed
                converter.OutputBitAlignment = pylon.OutputBitAlignment_MsbAligned
                
                # Convert image
                converted = converter.Convert(grab_result)
                img = converted.GetArray()
                
                print(f"✓ Converted to OpenCV format: {img.shape}")
                
                # Save test image
                cv2.imwrite("test_camera_image.jpg", img)
                print("✓ Test image saved as 'test_camera_image.jpg'")
                
            except ImportError:
                print("⚠ OpenCV not available - skipping image conversion test")
            except Exception as e:
                print(f"⚠ Error converting image: {e}")
            
        else:
            print("✗ Failed to capture image")
            print(f"  Error code: {grab_result.GetErrorCode()}")
            print(f"  Error description: {grab_result.GetErrorDescription()}")
        
        grab_result.Release()
        
        # Stop grabbing and close
        camera.StopGrabbing()
        camera.Close()
        print("✓ Camera closed")
        
        return True
        
    except Exception as e:
        print(f"✗ Error during image capture: {e}")
        return False

def main():
    print("BASLER CAMERA CONNECTION TEST")
    print("="*50)
    
    # Test PyPylon import
    pylon = test_pypylon_import()
    if not pylon:
        sys.exit(1)
    
    # Test camera detection
    cameras_found = test_camera_detection(pylon)
    if not cameras_found:
        sys.exit(1)
    
    # Test camera connection
    connection_success = test_camera_connection(pylon)
    if not connection_success:
        print("\n⚠ Camera detection succeeded but connection failed")
        print("This might indicate a driver or permission issue")
        sys.exit(1)
    
    # Test image capture
    capture_success = test_image_capture(pylon)
    if not capture_success:
        print("\n⚠ Camera connection succeeded but image capture failed")
        print("This might indicate a camera configuration issue")
        sys.exit(1)
    
    print("\n" + "="*50)
    print("✓ ALL TESTS PASSED!")
    print("Your Basler camera is working correctly")
    print("="*50)

if __name__ == "__main__":
    main()
