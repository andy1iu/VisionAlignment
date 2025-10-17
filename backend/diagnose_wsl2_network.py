#!/usr/bin/env python3
"""
WSL2 Network Diagnostic Tool
Diagnoses networking issues specific to WSL2 when connecting to RTSP streams
"""

import subprocess
import socket
import sys
import platform

PHONE_IP = "10.0.0.24"
RTSP_PORT = 8554

def get_system_info():
    """Get system information"""
    print("=" * 60)
    print("System Information")
    print("=" * 60)
    print(f"Platform: {platform.system()}")
    print(f"Platform details: {platform.platform()}")
    
    # Check if running in WSL
    try:
        with open('/proc/version', 'r') as f:
            version = f.read()
            if 'microsoft' in version.lower() or 'wsl' in version.lower():
                print("✓ Running in WSL2")
                print(f"Kernel: {version.strip()}")
            else:
                print("Running in native Linux")
    except:
        print("Not running in WSL")
    print()

def get_network_interfaces():
    """Get network interface information"""
    print("=" * 60)
    print("Network Interfaces")
    print("=" * 60)
    
    try:
        result = subprocess.run(['ip', 'addr', 'show'], 
                              capture_output=True, text=True)
        print(result.stdout)
    except Exception as e:
        print(f"Failed to get network interfaces: {e}")
    print()

def get_routing_table():
    """Show routing table"""
    print("=" * 60)
    print("Routing Table")
    print("=" * 60)
    
    try:
        result = subprocess.run(['ip', 'route'], 
                              capture_output=True, text=True)
        print(result.stdout)
    except Exception as e:
        print(f"Failed to get routing table: {e}")
    print()

def test_phone_connectivity():
    """Test connectivity to phone"""
    print("=" * 60)
    print(f"Testing Connectivity to Phone ({PHONE_IP})")
    print("=" * 60)
    
    # Ping test
    print(f"\n1. Ping test to {PHONE_IP}...")
    try:
        result = subprocess.run(['ping', '-c', '3', '-W', '2', PHONE_IP],
                              capture_output=True, text=True, timeout=10)
        if result.returncode == 0:
            print(f"✓ Phone is reachable via ping!")
            print(result.stdout)
        else:
            print(f"✗ Ping failed")
            print(result.stdout)
            print(result.stderr)
    except Exception as e:
        print(f"✗ Ping error: {e}")
    
    # TCP port test
    print(f"\n2. TCP port test to {PHONE_IP}:{RTSP_PORT}...")
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(5)
        result = sock.connect_ex((PHONE_IP, RTSP_PORT))
        if result == 0:
            print(f"✓ Port {RTSP_PORT} is open and reachable!")
            sock.close()
        else:
            print(f"✗ Port {RTSP_PORT} is not reachable (error code: {result})")
            sock.close()
    except Exception as e:
        print(f"✗ Port test error: {e}")
    
    print()

def get_windows_network_info():
    """Try to get Windows host network info"""
    print("=" * 60)
    print("Windows Host Network Information")
    print("=" * 60)
    
    print("\nAttempting to query Windows host network interfaces...")
    print("(This requires PowerShell access from WSL)\n")
    
    try:
        # Try to run Windows ipconfig from WSL
        result = subprocess.run(['powershell.exe', '-Command', 'ipconfig'],
                              capture_output=True, text=True, timeout=5)
        if result.returncode == 0:
            print(result.stdout)
        else:
            print("Could not access Windows network info")
    except Exception as e:
        print(f"Could not access Windows network info: {e}")
    print()

def check_dns_resolution():
    """Check DNS resolution"""
    print("=" * 60)
    print("DNS Resolution Test")
    print("=" * 60)
    
    try:
        hostname = socket.gethostname()
        print(f"WSL Hostname: {hostname}")
        
        # Try to resolve hostname
        ip = socket.gethostbyname(hostname)
        print(f"WSL IP: {ip}")
        
        # Try to get all network addresses
        addrs = socket.getaddrinfo(hostname, None)
        print(f"\nAll addresses for {hostname}:")
        for addr in addrs:
            print(f"  {addr[4][0]}")
            
    except Exception as e:
        print(f"DNS resolution error: {e}")
    print()

def print_wsl2_solutions():
    """Print solutions for WSL2 networking issues"""
    print("=" * 60)
    print("WSL2 Networking Solutions")
    print("=" * 60)
    print("""
WSL2 uses a virtualized network adapter, which can cause issues when
trying to connect to devices on your local network (like your phone).

SOLUTION 1: Use Windows Host IP (Recommended)
----------------------------------------------
Instead of accessing the RTSP stream from WSL2, proxy it through Windows:

1. On Windows, install a simple proxy or use the backend server on Windows
2. Or use 'localhost' or '127.0.0.1' if the phone app runs on Windows

SOLUTION 2: Bridge WSL2 Network
--------------------------------
Configure WSL2 to use bridged networking instead of NAT:

1. Create/edit: C:\\Users\\<YourName>\\.wslconfig
2. Add:
   [wsl2]
   networkingMode=bridged
   vmSwitch=<Your-VMSwitch-Name>

3. Restart WSL: wsl --shutdown

SOLUTION 3: Port Forwarding from Windows
-----------------------------------------
Forward the RTSP port from Windows to WSL2:

In Windows PowerShell (as Administrator):
netsh interface portproxy add v4tov4 listenport=8554 listenaddress=0.0.0.0 \\
    connectport=8554 connectaddress=<WSL2-IP>

SOLUTION 4: Access via Windows Host
------------------------------------
Find your Windows host IP from WSL2 and use that:

From WSL, your Windows host is usually accessible at the IP shown in:
  ip route show | grep default | awk '{print $3}'

Then configure any Windows-side proxy or access.

SOLUTION 5: Use WSL1 Instead (Not Recommended)
-----------------------------------------------
WSL1 uses Windows network stack directly, but has other limitations.

RECOMMENDED APPROACH FOR YOUR SETUP:
-------------------------------------
Since the RTSP stream is from your phone on the local WiFi network:

1. Check if WSL2 can reach the phone (see ping test above)
2. If ping works but RTSP doesn't, it's likely a protocol/firewall issue
3. If ping doesn't work, use one of the solutions above
4. Easiest: Run the backend server on Windows (not WSL2) OR use bridged network

""")

def main():
    print("\n" + "=" * 60)
    print("WSL2 Network Diagnostic Tool")
    print("=" * 60 + "\n")
    
    get_system_info()
    get_network_interfaces()
    get_routing_table()
    check_dns_resolution()
    test_phone_connectivity()
    get_windows_network_info()
    print_wsl2_solutions()
    
    print("=" * 60)
    print("Diagnostic Complete")
    print("=" * 60)

if __name__ == "__main__":
    main()


