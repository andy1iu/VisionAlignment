# Ford Vision Alignment

A vision-based alignment system for operator UI with real-time camera feed and alignment controls.

## Setup

### 1. Python Environment

Create the conda environment from [environment.yml](environment.yml):
```bash
conda env create -f environment.yml
conda activate vision
```

### 2. Frontend Dependencies

Install Node.js dependencies:
```bash
npm install
```

### 3. Camera Configuration

Add your RTSP camera stream URL to [.env.local](.env.local):
```bash
VITE_LINE1_MAIN_STREAM_URL=rtsp://YOUR_CAMERA_IP:8554/live.sdp
```

## Running the Application

The application requires three servers running simultaneously:

### 1. Camera Server
```bash
conda activate vision
python backend/start_server.py
```
Runs on `http://localhost:8000`

### 2. Region Calibration Server
```bash
conda activate vision
python backend/region_calibration_server.py
```
Runs on `http://localhost:5001`

### 3. Frontend Development Server
```bash
npm run dev
```
Runs on `http://localhost:3000`

Access the application at: **http://localhost:3000/tasks**

## Usage

- Navigate to the main dashboard to view camera feeds and alignment controls
- Use the alignment view to see real-time alignment data and instructions
- Access demo view at `/demo` route for testing
