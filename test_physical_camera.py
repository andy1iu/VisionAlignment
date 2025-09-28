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
    """Test camera detection with Linux-specific configurations"""
    print("\n" + "="*50)
    print("DETECTING BASLER CAMERAS")
    print("="*50)
    
    try:
        # Get the transport layer factory
        tl_factory = pylon.TlFactory.GetInstance()
        
        # For Linux GigE cameras, we need to configure network settings
        print("Configuring network settings for GigE cameras...")
        
        # Enumerate all devices first
        devices = tl_factory.EnumerateDevices()
        
        # Filter for GigE devices manually
        gige_devices = []
        for device in devices:
            try:
                if device.GetDeviceClass() == pylon.DeviceClass_GigE:
                    gige_devices.append(device)
            except:
                # If GetDeviceClass() is not available, assume it might be GigE
                gige_devices.append(device)
        
        if gige_devices:
            print(f"Found {len(gige_devices)} GigE camera(s)")
            devices = gige_devices
        else:
            print("No GigE cameras found, checking all device types...")
            # Use all devices if no GigE devices found
        
        if not devices:
            print("✗ No Basler cameras found")
            print("\nLinux Troubleshooting:")
            print("1. Check camera connection (USB3 or GigE)")
            print("2. Install Basler Pylon SDK for Linux")
            print("3. Check camera drivers and permissions")
            print("4. For GigE cameras:")
            print("   - Set camera IP to 169.254.1.10")
            print("   - Set subnet mask to 255.255.0.0")
            print("   - Set gateway to 35.0.16.1")
            print("   - Configure network interface accordingly")
            print("5. Check if camera is in the same network segment")
            print("6. Try running: sudo pylonipconf")
            print("7. Check firewall settings")
            return False
        
        print(f"✓ Found {len(devices)} camera(s):")
        
        for i, device in enumerate(devices):
            print(f"\nCamera {i+1}:")
            print(f"  Model: {device.GetModelName()}")
            print(f"  Serial: {device.GetSerialNumber()}")
            print(f"  Vendor: {device.GetVendorName()}")
            print(f"  Friendly Name: {device.GetFriendlyName()}")
            print(f"  Device Class: {device.GetDeviceClass()}")
            
            # For GigE cameras, show network information
            try:
                if device.GetDeviceClass() == pylon.DeviceClass_GigE:
                    try:
                        if hasattr(device, 'GetIpAddress'):
                            print(f"  IP Address: {device.GetIpAddress()}")
                        if hasattr(device, 'GetSubnetMask'):
                            print(f"  Subnet Mask: {device.GetSubnetMask()}")
                        if hasattr(device, 'GetDefaultGateway'):
                            print(f"  Gateway: {device.GetDefaultGateway()}")
                        if hasattr(device, 'GetMacAddress'):
                            print(f"  MAC Address: {device.GetMacAddress()}")
                    except:
                        print("  Network info: Not available")
            except:
                # If GetDeviceClass() is not available, skip network info
                pass
        
        return True
        
    except Exception as e:
        print(f"✗ Error detecting cameras: {e}")
        print("\nLinux-specific error handling:")
        print("1. Check if running as root or with proper permissions")
        print("2. Verify Pylon SDK installation")
        print("3. Check if camera is properly configured")
        return False

def configure_gige_camera_network(pylon, device):
    """Configure GigE camera network settings for Linux"""
    try:
        # Check if this is a GigE camera
        try:
            if device.GetDeviceClass() != pylon.DeviceClass_GigE:
                return True  # Not a GigE camera, skip network configuration
        except:
            # If GetDeviceClass() is not available, assume it might be GigE
            pass
        
        print("Configuring GigE camera network settings...")
        
        # Create a camera object for configuration
        camera = pylon.InstantCamera(pylon.TlFactory.GetInstance().CreateDevice(device))
        camera.Open()
        
        # Configure network settings - these might not be available in all PyPylon versions
        try:
            # Try to set IP address
            if hasattr(camera.DeviceInfo, 'SetIpAddress'):
                camera.DeviceInfo.SetIpAddress("169.254.1.10")
                print("✓ Set IP address to 169.254.1.10")
            else:
                print("⚠ IP address setting not available in this PyPylon version")
        except Exception as e:
            print(f"⚠ Could not set IP address: {e}")
        
        try:
            # Try to set subnet mask
            if hasattr(camera.DeviceInfo, 'SetSubnetMask'):
                camera.DeviceInfo.SetSubnetMask("255.255.0.0")
                print("✓ Set subnet mask to 255.255.0.0")
            else:
                print("⚠ Subnet mask setting not available in this PyPylon version")
        except Exception as e:
            print(f"⚠ Could not set subnet mask: {e}")
        
        try:
            # Try to set default gateway
            if hasattr(camera.DeviceInfo, 'SetDefaultGateway'):
                camera.DeviceInfo.SetDefaultGateway("35.0.16.1")
                print("✓ Set default gateway to 35.0.16.1")
            else:
                print("⚠ Default gateway setting not available in this PyPylon version")
        except Exception as e:
            print(f"⚠ Could not set default gateway: {e}")
        
        camera.Close()
        return True
        
    except Exception as e:
        print(f"⚠ Error configuring network settings: {e}")
        print("Note: Network configuration may need to be done manually using pylonipconf")
        return False

def test_camera_connection(pylon):
    """Test connecting to the first available camera with Linux optimizations"""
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
        
        # Configure network for GigE cameras
        for device in devices:
            if device.GetDeviceClass() == pylon.DeviceClass_GigE:
                configure_gige_camera_network(pylon, device)
                break
        
        # Try to create and open the first camera
        print(f"Attempting to connect to: {devices[0].GetModelName()}")
        
        camera = pylon.InstantCamera(tl_factory.CreateDevice(devices[0]))
        camera.Open()
        
        print("✓ Camera opened successfully")
        
        # Get camera information
        print(f"  Model: {camera.DeviceInfo.GetModelName()}")
        print(f"  Serial: {camera.DeviceInfo.GetSerialNumber()}")
        print(f"  Firmware: {camera.DeviceInfo.GetFirmwareVersion()}")
        
        # For GigE cameras, show network info
        try:
            if camera.DeviceInfo.GetDeviceClass() == pylon.DeviceClass_GigE:
                try:
                    if hasattr(camera.DeviceInfo, 'GetIpAddress'):
                        print(f"  IP Address: {camera.DeviceInfo.GetIpAddress()}")
                    if hasattr(camera.DeviceInfo, 'GetSubnetMask'):
                        print(f"  Subnet Mask: {camera.DeviceInfo.GetSubnetMask()}")
                    if hasattr(camera.DeviceInfo, 'GetDefaultGateway'):
                        print(f"  Gateway: {camera.DeviceInfo.GetDefaultGateway()}")
                except:
                    print("  Network info: Not available")
        except:
            # If GetDeviceClass() is not available, skip network info
            pass
        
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
        print("\nLinux-specific connection troubleshooting:")
        print("1. Check if camera is properly configured with correct IP")
        print("2. Verify network interface is in the same subnet")
        print("3. Try running: sudo pylonipconf")
        print("4. Check if firewall is blocking camera communication")
        print("5. Ensure camera is powered on and connected")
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
    print("BASLER CAMERA CONNECTION TEST - LINUX VERSION")
    print("="*50)
    print("This script is optimized for Linux environments with GigE cameras")
    print("Expected camera configuration:")
    print("  IP Address: 169.254.1.10")
    print("  Subnet Mask: 255.255.0.0")
    print("  Default Gateway: 35.0.16.1")
    print("="*50)
    
    # Test PyPylon import
    pylon = test_pypylon_import()
    if not pylon:
        print("\nLinux Installation Notes:")
        print("1. Install Basler Pylon SDK for Linux")
        print("2. Install PyPylon: pip install pypylon")
        print("3. Ensure proper permissions (may need sudo)")
        print("4. Check if camera drivers are installed")
        sys.exit(1)
    
    # Test camera detection
    cameras_found = test_camera_detection(pylon)
    if not cameras_found:
        print("\nLinux Setup Checklist:")
        print("1. Install Basler Pylon SDK for Linux")
        print("2. Configure camera network settings:")
        print("   - IP: 169.254.1.10")
        print("   - Subnet: 255.255.0.0")
        print("   - Gateway: 35.0.16.1")
        print("3. Configure Linux network interface:")
        print("   - Set interface IP in same subnet (e.g., 169.254.1.1)")
        print("   - Use: sudo ip addr add 169.254.1.1/16 dev <interface>")
        print("4. Run: sudo pylonipconf to configure camera")
        print("5. Check firewall: sudo ufw allow from 169.254.0.0/16")
        sys.exit(1)
    
    # Test camera connection
    connection_success = test_camera_connection(pylon)
    if not connection_success:
        print("\n⚠ Camera detection succeeded but connection failed")
        print("This might indicate a network configuration issue")
        print("\nLinux Network Troubleshooting:")
        print("1. Check if camera IP is correct: ping 169.254.1.10")
        print("2. Verify network interface configuration")
        print("3. Check firewall settings")
        print("4. Try running: sudo pylonipconf")
        print("5. Ensure camera is powered on and connected")
        sys.exit(1)
    
    # Test image capture
    capture_success = test_image_capture(pylon)
    if not capture_success:
        print("\n⚠ Camera connection succeeded but image capture failed")
        print("This might indicate a camera configuration issue")
        print("\nLinux Camera Troubleshooting:")
        print("1. Check camera permissions")
        print("2. Verify camera is not being used by another process")
        print("3. Check camera firmware version")
        print("4. Try running with sudo if permission issues")
        sys.exit(1)
    
    print("\n" + "="*50)
    print("✓ ALL TESTS PASSED!")
    print("Your Basler camera is working correctly on Linux")
    print("Camera is ready for use with the Ford Vision Alignment System")
    print("="*50)

if __name__ == "__main__":
    main()
