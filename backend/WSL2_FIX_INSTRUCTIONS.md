# WSL2 RTSP Connection Fix - Step by Step Guide

## Problem Identified ✓

Your diagnostic shows:
- ✅ Phone is reachable via ping (10.0.0.24)
- ❌ Port 8554 is BLOCKED (RTSP cannot connect)
- Windows PC: 10.0.0.241 (on same network as phone)
- WSL2: 172.29.56.45 (virtual network)

**Root Cause**: WSL2's virtual network cannot access the RTSP port on your phone, even though they can ping each other.

---

## 🚀 RECOMMENDED SOLUTION (Fastest)

### Option A: Enable WSL2 Mirrored Networking (Windows 11 22H2 or later)

This is the **best permanent solution** if you have Windows 11.

#### Steps:

1. **Open Windows PowerShell** (not WSL terminal)

2. **Check your Windows version**:
   ```powershell
   winver
   ```
   (Need Windows 11 22H2 or later)

3. **Create/Edit `.wslconfig`**:
   ```powershell
   notepad $env:USERPROFILE\.wslconfig
   ```

4. **Add these lines** to the file:
   ```ini
   [wsl2]
   networkingMode=mirrored
   firewall=true
   ```

5. **Save and close** the file

6. **Shutdown WSL2**:
   ```powershell
   wsl --shutdown
   ```

7. **Restart your WSL2 terminal** (just open it again)

8. **Test the connection**:
   ```bash
   cd /home/totech711/projects/ford-vision-alignment/backend
   python3 test_phone_camera.py
   ```

   If successful, start your server normally!

---

## 🔧 ALTERNATIVE SOLUTIONS

### Option B: Quick Proxy with socat (Any Windows version)

This creates a local proxy that forwards the RTSP stream.

#### Steps:

1. **Install socat in WSL2**:
   ```bash
   sudo apt-get update
   sudo apt-get install -y socat
   ```

2. **Start the proxy** (in WSL2 terminal):
   ```bash
   socat TCP4-LISTEN:8554,fork,reuseaddr TCP4:10.0.0.24:8554 &
   ```
   
   This runs in the background and forwards local port 8554 to your phone.

3. **Update your `.env.local`** to use localhost:
   ```bash
   VITE_LINE1_MAIN_STREAM_URL=rtsp://localhost:8554/live.sdp
   ```

4. **Update `phone_camera_config.json`**:
   ```json
   {
     "phone_camera": {
       "rtsp_url": "rtsp://localhost:8554/live.sdp",
       "width": 720,
       "height": 540,
       "fps": 30
     }
   }
   ```

5. **Test the connection**:
   ```bash
   python3 test_phone_camera.py
   ```

6. **Start your server**:
   ```bash
   python3 start_with_phone_camera.py
   ```

**Note**: You'll need to run the socat command each time you restart WSL2.

---

### Option C: Windows Firewall Rule

Allow WSL2 to access external RTSP ports.

#### Steps (in Windows PowerShell as Administrator):

```powershell
New-NetFirewallRule -DisplayName "WSL2 RTSP Inbound" -Direction Inbound -Protocol TCP -LocalPort 8554 -Action Allow
New-NetFirewallRule -DisplayName "WSL2 RTSP Outbound" -Direction Outbound -Protocol TCP -RemotePort 8554 -Action Allow
```

Then test the connection from WSL2.

---

### Option D: Use Windows Hyper-V Port Forwarding

Forward the RTSP port from your phone to WSL2.

#### Steps (in Windows PowerShell as Administrator):

```powershell
netsh interface portproxy add v4tov4 listenaddress=172.29.56.45 listenport=8554 connectaddress=10.0.0.24 connectport=8554
```

Replace `172.29.56.45` with your actual WSL2 IP if different.

---

## 📋 Comparison of Solutions

| Solution | Difficulty | Permanent | Best For |
|----------|-----------|-----------|----------|
| **Option A: Mirrored Network** | Easy | ✓ | Windows 11 users (best option) |
| **Option B: socat Proxy** | Easy | ✗ (need to restart) | Quick testing, any Windows version |
| **Option C: Firewall Rule** | Medium | ✓ | Any Windows version |
| **Option D: Port Forward** | Hard | ✓ | Advanced users |

---

## ✅ Testing After Fix

After applying any solution, test with:

```bash
cd /home/totech711/projects/ford-vision-alignment/backend
python3 test_phone_camera.py
```

You should see:
- ✓ Phone is reachable
- ✓ Port 8554 is open and reachable
- ✓ Frame captured successfully

Then start your server:
```bash
python3 start_with_phone_camera.py
```

---

## 🐛 Troubleshooting

### Still can't connect after trying Option A?

Check your Windows version:
```powershell
winver
```

Mirrored networking requires:
- Windows 11 version 22H2 (Build 22621) or later
- WSL version 2.0.0 or later

Check WSL version:
```powershell
wsl --version
```

If your versions are too old, use **Option B (socat)** instead.

### socat command fails?

Make sure port 8554 isn't already in use:
```bash
netstat -tulpn | grep 8554
```

If it's in use, kill the process:
```bash
pkill socat
```

Then try again.

### Phone RTSP stream not working at all?

1. Make sure the RTSP app is actively streaming (not just running)
2. Check the exact URL in the app - it might be `/video` instead of `/live.sdp`
3. Try accessing the stream from Windows using VLC to confirm it works:
   - Open VLC on Windows
   - Media → Open Network Stream
   - Enter: `rtsp://10.0.0.24:8554/live.sdp`
   - If this doesn't work, the issue is with the phone app, not WSL2

---

## 🎯 My Recommendation

1. **Try Option A first** if you have Windows 11 (it's the cleanest solution)
2. **If Option A doesn't work** or you have Windows 10, use **Option B (socat)** for quick testing
3. **For a permanent solution on Windows 10**, use **Option C (Firewall Rule)**

---

## 📝 Why This Works on macOS but Not Windows WSL2

- **macOS**: Your Mac connects directly to WiFi, so it's on the same network as your phone (10.0.0.x)
- **Windows**: Your Windows PC is on the same network (10.0.0.241), but WSL2 runs in a VM with NAT networking (172.29.x.x)
- **WSL2 NAT**: By default, WSL2 can access the internet and ping devices, but some ports/protocols are blocked by Windows Firewall or Hyper-V NAT

The solutions above either:
- Make WSL2 appear on the same network (Option A)
- Proxy the connection locally (Option B)
- Open the firewall (Option C)
- Forward the port (Option D)

---

**Good luck! Let me know which solution works for you!** 🚀


